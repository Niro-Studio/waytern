import type { CampaignType } from "@/lib/categories";
import { isSurface, parseSurfaceLayout, surfacesFor } from "@/lib/sponsor-surface";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { campaigns, spots, sponsorships, type Campaign } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { AppError } from "@/lib/errors";
import { assertHttpUrl, assertImageUrl } from "@/lib/http";
import { MAX_IMAGE_FIELD_LENGTH } from "@/lib/image-url";
import { buildCampaignValues, createCampaignSchema, MAX_PURPOSE_LENGTH } from "@/lib/domain/campaigns";
import { assertAttachments, assertGallery, assertVideoUrl } from "@/lib/campaign-media";
import { reconcileSpot, type ChainProbe } from "@/lib/domain/reserve";
import { isTravel, type Category } from "@/lib/categories";
import { formatCents } from "@/lib/money";

/** The only fields that can change once a milestone is funded or reserved. */
export const LOCKED_EDITABLE = ["purpose", "coverUrl", "eventUrl", "evidenceUrl", "videoUrl", "galleryImages", "attachments"] as const;

export const LOCKED_EDIT_MESSAGE =
  "This campaign already has funded or reserved milestones, so only the description, cover image, event link and evidence link can change. Amounts, milestones and release conditions stay fixed to protect sponsors.";
export const LOCKED_CANCEL_MESSAGE =
  "This campaign has funded or reserved milestones, so it cannot be cancelled. The USDC stays in escrow until each milestone is released.";

const OPEN_SPONSORSHIP = ["pending", "funded", "approved", "disbursed"];

export type CampaignLock = { locked: boolean; reason: "funded" | "pending" | null };

export async function campaignLock(db: Database, campaignId: string): Promise<CampaignLock> {
  const rows = await db.select({ status: spots.status }).from(spots).where(eq(spots.campaignId, campaignId));
  if (rows.some((row) => ["funded", "approved", "disbursed"].includes(row.status))) return { locked: true, reason: "funded" };
  const pending = await db
    .select({ id: sponsorships.id })
    .from(sponsorships)
    .innerJoin(spots, eq(spots.id, sponsorships.spotId))
    .where(and(eq(spots.campaignId, campaignId), inArray(sponsorships.status, OPEN_SPONSORSHIP)))
    .limit(1);
  if (pending.length > 0 || rows.some((row) => row.status === "pending")) return { locked: true, reason: "pending" };
  return { locked: false, reason: null };
}

async function loadOwned(db: Database, slug: string, address: string, probe: ChainProbe): Promise<Campaign> {
  const [campaign] = await db.select().from(campaigns).where(eq(campaigns.slug, slug)).limit(1);
  if (!campaign) throw new AppError("NOT_FOUND", "That campaign does not exist.", 404);
  if (campaign.builderAddress !== address) {
    throw new AppError("FORBIDDEN", "Only the builder who created this campaign can change it.", 403);
  }
  if (campaign.status === "cancelled") {
    throw new AppError("CAMPAIGN_CANCELLED", "This campaign was cancelled and can no longer be changed.", 409);
  }
  // A lapsed reservation should not keep a campaign locked.
  for (const spot of await db.select().from(spots).where(eq(spots.campaignId, campaign.id))) {
    if (spot.status === "pending") await reconcileSpot(db, spot.id, probe);
  }
  return campaign;
}

const urlOrNull = (label: string) =>
  z
    .union([z.string().trim().max(500, `${label} must be 500 characters or fewer.`), z.null()])
    .optional();

const lockedSchema = z.object({
  purpose: z
    .string()
    .trim()
    .min(10, "Describe the campaign in a sentence or two.")
    .max(MAX_PURPOSE_LENGTH, `The description must be ${MAX_PURPOSE_LENGTH} characters or fewer.`)
    .optional(),
  coverUrl: z.union([z.string().trim().max(MAX_IMAGE_FIELD_LENGTH, "The cover image URL is too long."), z.null()]).optional(),
  eventUrl: urlOrNull("The event URL"),
  evidenceUrl: urlOrNull("The evidence URL"),
  videoUrl: z.union([z.string().trim().max(500, "The video link must be 500 characters or fewer."), z.null()]).optional(),
  galleryImages: z.array(z.string()).optional(),
  attachments: z.array(z.object({ label: z.string(), url: z.string() })).optional(),
});

function link(value: string | null | undefined, label: string, image?: string): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value.trim() === "") return null;
  return image ? assertImageUrl(value, label, image) : assertHttpUrl(value, label);
}

async function updateLimited(db: Database, campaign: Campaign, body: Record<string, unknown>): Promise<Campaign> {
  const parsed = lockedSchema.safeParse(body);
  if (!parsed.success) {
    throw new AppError("INVALID_CAMPAIGN", parsed.error.issues.map((issue) => issue.message).join(" "), 400);
  }
  const travel = isTravel(campaign.category as Category);
  if (!travel && (parsed.data.eventUrl !== undefined || parsed.data.evidenceUrl !== undefined)) {
    throw new AppError("INVALID_CAMPAIGN", "This campaign type has no event or evidence link.", 400);
  }
  const patch: Partial<typeof campaigns.$inferInsert> = {};
  if (parsed.data.purpose !== undefined) patch.purpose = parsed.data.purpose;
  const cover = link(parsed.data.coverUrl, "Cover image URL", "cover image");
  if (cover !== undefined) patch.coverUrl = cover;
  const event = link(parsed.data.eventUrl, "Event URL");
  if (event !== undefined) {
    if (event === null) throw new AppError("INVALID_CAMPAIGN", "Enter the event URL.", 400);
    patch.eventUrl = event;
  }
  const evidence = link(parsed.data.evidenceUrl, "Eligibility evidence URL");
  if (evidence !== undefined) {
    if (evidence === null) throw new AppError("INVALID_CAMPAIGN", "Enter a public eligibility link.", 400);
    patch.evidenceUrl = evidence;
  }
  if (parsed.data.videoUrl !== undefined) patch.videoUrl = assertVideoUrl(parsed.data.videoUrl);
  if (parsed.data.galleryImages !== undefined) patch.galleryImages = assertGallery(parsed.data.galleryImages);
  if (parsed.data.attachments !== undefined) patch.attachments = assertAttachments(parsed.data.attachments);
  if (Object.keys(patch).length === 0) return campaign;
  const [updated] = await db.update(campaigns).set(patch).where(eq(campaigns.id, campaign.id)).returning();
  if (!updated) throw new AppError("INTERNAL", "The campaign was not saved.", 500);
  return updated;
}

/**
 * Edits a campaign. Only its builder can. With no funded or reserved milestone everything can change;
 * with one, only the description, cover image, event link and evidence link can.
 */
export async function updateCampaign(
  db: Database,
  input: { slug: string; address: string; body: unknown; now?: Date },
  probe: ChainProbe,
): Promise<{ campaign: Campaign; locked: boolean }> {
  const campaign = await loadOwned(db, input.slug, input.address, probe);
  const body = input.body && typeof input.body === "object" ? (input.body as Record<string, unknown>) : null;
  if (!body) throw new AppError("INVALID_CAMPAIGN", "Check the campaign form and try again.", 400);
  const now = input.now ?? new Date();

  return db.transaction(async (tx) => {
    const executor = tx as unknown as Database;
    await executor.select({ id: campaigns.id }).from(campaigns).where(eq(campaigns.id, campaign.id)).for("update");
    const lock = await campaignLock(executor, campaign.id);
    const keys = Object.keys(body);
    const fullEdit = "spots" in body;

    if (lock.locked) {
      if (keys.some((key) => !(LOCKED_EDITABLE as readonly string[]).includes(key))) {
        throw new AppError("CAMPAIGN_LOCKED", LOCKED_EDIT_MESSAGE, 409);
      }
      return { campaign: await updateLimited(executor, campaign, body), locked: true };
    }
    if (!fullEdit) {
      if ("sponsorSurface" in body || "surfaceLayout" in body) {
        const surface = "sponsorSurface" in body ? body.sponsorSurface : campaign.sponsorSurface;
        if (surface !== null && !(isSurface(surface) && surfacesFor(campaign.campaignType as CampaignType).includes(surface))) {
          throw new AppError("INVALID_CAMPAIGN", "That item is not available for this campaign type.", 400);
        }
        const spotCount = (await executor.select({ id: spots.id }).from(spots).where(eq(spots.campaignId, campaign.id))).length;
        let layout = campaign.surfaceLayout;
        if (surface === null) layout = null;
        else if ("surfaceLayout" in body) {
          if (body.surfaceLayout === null) layout = null;
          else {
            const parsed = parseSurfaceLayout(body.surfaceLayout, spotCount);
            if (!parsed) throw new AppError("INVALID_CAMPAIGN", "The surface layout must match the number of spots.", 400);
            layout = parsed;
          }
        } else if (layout && !parseSurfaceLayout(layout, spotCount)) {
          layout = null;
        }
        await executor.update(campaigns).set({ sponsorSurface: surface as string | null, surfaceLayout: layout }).where(eq(campaigns.id, campaign.id));
      }
      const { sponsorSurface: _ignored, surfaceLayout: _layout, ...rest } = body;
      void _ignored;
      void _layout;
      return { campaign: await updateLimited(executor, campaign, rest), locked: false };
    }

    const parsed = createCampaignSchema.safeParse({
      ...body,
      builderAddress: campaign.builderAddress,
      builderName: typeof body.builderName === "string" ? body.builderName : campaign.builderName,
      category: body.category ?? campaign.category,
      campaignType: body.campaignType ?? campaign.campaignType,
      // null or "" means the builder removed the cover; the schema only takes text.
      coverUrl: typeof body.coverUrl === "string" ? body.coverUrl : undefined,
    });
    if (!parsed.success) {
      throw new AppError("INVALID_CAMPAIGN", parsed.error.issues.map((issue) => issue.message).join(" ") || "Check the campaign form and try again.", 400);
    }
    if (parsed.data.category !== campaign.category) {
      throw new AppError("INVALID_CAMPAIGN", "The category cannot change after publishing.", 400);
    }
    const values = buildCampaignValues(parsed.data, now);
    const [updated] = await executor
      .update(campaigns)
      .set({
        builderName: parsed.data.builderName.trim(),
        title: values.title,
        // A form that does not send a cover keeps the current one; sending an empty value removes it.
        coverUrl: "coverUrl" in body ? values.coverUrl : campaign.coverUrl,
        // Media is kept unless the form explicitly sends a new value (an empty one removes it).
        ...(values.videoUrl !== undefined ? { videoUrl: values.videoUrl } : {}),
        ...(values.galleryImages !== undefined ? { galleryImages: values.galleryImages } : {}),
        ...(values.attachments !== undefined ? { attachments: values.attachments } : {}),
        sponsorSurface: values.sponsorSurface,
        surfaceLayout: values.surfaceLayout,
        eventName: values.travel ? values.title : null,
        eventUrl: values.eventUrl,
        location: parsed.data.location?.trim() || null,
        purpose: parsed.data.purpose.trim(),
        budgetUsdc: formatCents(values.budget),
        missingAmountUsdc: formatCents(values.missing),
        deadline: values.deadline,
        evidenceUrl: values.evidenceUrl,
        releaseCondition: values.travel ? (parsed.data.releaseCondition ?? "").trim() : null,
      })
      .where(eq(campaigns.id, campaign.id))
      .returning();
    if (!updated) throw new AppError("INTERNAL", "The campaign was not saved.", 500);
    await executor.delete(spots).where(eq(spots.campaignId, campaign.id));
    await executor.insert(spots).values(
      values.priced.map((spot, index) => ({
        campaignId: campaign.id,
        name: spot.name,
        perk: spot.perk,
        covers: spot.covers,
        sponsorGets: spot.sponsorGets,
        priceUsdc: spot.priceUsdc,
        releaseCondition: spot.releaseCondition,
        proofType: spot.proofType,
        sortOrder: index,
        status: "available" as const,
      })),
    );
    return { campaign: updated, locked: false };
  });
}

/** Cancels a campaign that has no funded or reserved milestone. Only its builder can. */
export async function cancelCampaign(
  db: Database,
  input: { slug: string; address: string },
  probe: ChainProbe,
): Promise<Campaign> {
  const campaign = await loadOwned(db, input.slug, input.address, probe);
  return db.transaction(async (tx) => {
    const executor = tx as unknown as Database;
    await executor.select({ id: campaigns.id }).from(campaigns).where(eq(campaigns.id, campaign.id)).for("update");
    const lock = await campaignLock(executor, campaign.id);
    if (lock.locked) throw new AppError("CAMPAIGN_LOCKED", LOCKED_CANCEL_MESSAGE, 409);
    const [updated] = await executor.update(campaigns).set({ status: "cancelled" }).where(eq(campaigns.id, campaign.id)).returning();
    if (!updated) throw new AppError("INTERNAL", "The campaign was not cancelled.", 500);
    return updated;
  });
}
