import { SURFACES, parseSurfaceLayout, surfacesFor, type Cell } from "@/lib/sponsor-surface";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { campaigns, spots, type Campaign, type Spot } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { AppError } from "@/lib/errors";
import { assertHttpUrl, assertImageUrl } from "@/lib/http";
import { MAX_IMAGE_FIELD_LENGTH } from "@/lib/image-url";
import { assertAttachments, assertGallery, assertVideoUrl, MAX_ATTACHMENTS, MAX_GALLERY_IMAGES } from "@/lib/campaign-media";

export const MAX_PURPOSE_LENGTH = 5000;
import { campaignSlug } from "@/lib/ids";
import { ALL_CATEGORIES, PROOF_TYPES, TRAVEL, isTravel, serializeProofTypes, typeOfCategory, type Category } from "@/lib/categories";
import { deadlineIssue } from "@/lib/create-draft";
import { campaignUsdcIssue, formatCents, toCents } from "@/lib/money";
import { assertPublicKey } from "@/lib/stellar/addresses";
import type { NetworkName } from "@/lib/config";
import { recordCampaignFxSnapshot } from "@/lib/domain/fx-snapshots";
import { BUDGET_CURRENCIES, cachedOraclePrices, type BudgetCurrency, type OraclePrices } from "@/lib/stellar/reflector";

const ADDRESS_MESSAGE = "Enter a valid Stellar address (starts with G, 56 characters).";
const OWNERSHIP_MESSAGE = "Sign with the wallet that owns this Stellar address.";

const spotInput = z.object({
  name: z.string().trim().min(2, "Enter a spot name.").max(80, "Spot names must be 80 characters or fewer."),
  covers: z.string().trim().max(280, "What the spot covers must be 280 characters or fewer.").optional(),
  sponsorGets: z.string().trim().max(280, "What the sponsor gets must be 280 characters or fewer.").optional(),
  priceUsdc: z.string().trim().min(1, "Enter a spot price in USDC.").max(24, "Enter a spot price in USDC."),
  releaseCondition: z.string().trim().max(500, "The release condition must be 500 characters or fewer.").optional(),
  /** Older clients send one `proofType`; the forms send `proofTypes` with one or more. */
  proofType: z.enum(PROOF_TYPES).optional(),
  proofTypes: z.array(z.enum(PROOF_TYPES)).max(PROOF_TYPES.length, "Choose up to three proof types.").optional(),
});

function spotProofs(spot: { proofType?: string; proofTypes?: string[] }): string | null {
  return serializeProofTypes([...(spot.proofTypes ?? []), ...(spot.proofType ? [spot.proofType] : [])]);
}

const optionalText = (max: number, message: string) => z.string().trim().max(max, message).optional();

export const createCampaignSchema = z
  .object({
    campaignType: z.enum(["individual", "community"]).optional(),
    category: z.enum(ALL_CATEGORIES as [Category, ...Category[]]).optional(),
    builderName: z.string().trim().min(2, "Enter your name.").max(80, "Name must be 80 characters or fewer."),
    builderAddress: z.string().trim().regex(/^G[A-Z2-7]{55}$/, ADDRESS_MESSAGE),
    title: optionalText(80, "The title must be 80 characters or fewer."),
    eventName: optionalText(500, "Event name must be 80 characters or fewer."),
    eventUrl: optionalText(500, "Event URL must be 500 characters or fewer."),
    location: optionalText(80, "Location must be 80 characters or fewer."),
    purpose: z.string().trim().max(MAX_PURPOSE_LENGTH, `The description must be ${MAX_PURPOSE_LENGTH} characters or fewer.`),
    budgetUsdc: optionalText(24, "Enter a budget in USDC."),
    /** Currency the builder typed the amounts in. Only used to store an audit snapshot; amounts are always USDC. */
    budgetCurrency: z.enum(BUDGET_CURRENCIES as [BudgetCurrency, ...BudgetCurrency[]]).optional(),
    deadline: optionalText(80, "The deadline is not a valid date."),
    coverUrl: optionalText(MAX_IMAGE_FIELD_LENGTH, "The cover image URL is too long."),
    /** Optional media. Omitted means "unchanged" on edit; an empty value removes it. */
    videoUrl: z.string().trim().max(500, "The video link must be 500 characters or fewer.").nullish(),
    galleryImages: z.array(z.string(), { message: "The photo gallery must be a list of images." }).max(MAX_GALLERY_IMAGES, `A campaign can have at most ${MAX_GALLERY_IMAGES} gallery photos.`).optional(),
    attachments: z.array(z.object({ label: z.string(), url: z.string() }), { message: "Supporting documents must be a list." }).max(MAX_ATTACHMENTS, `A campaign can have at most ${MAX_ATTACHMENTS} supporting documents.`).optional(),
    sponsorSurface: z.enum(SURFACES, { message: "Choose a valid item to carry your sponsors on." }).nullish(),
    surfaceLayout: z
      .array(
        z.object({
          x: z.number(),
          y: z.number(),
          w: z.number(),
          h: z.number(),
        }),
      )
      .max(12, "The surface layout must match the number of spots.")
      .nullish(),
    evidenceUrl: optionalText(500, "The eligibility link must be 500 characters or fewer."),
    releaseCondition: optionalText(1000, "The release condition must be 1000 characters or fewer."),
    spots: z.array(spotInput).min(1, "Add at least one spot."),
  })
  .superRefine((value, ctx) => {
    const category: Category = value.category ?? TRAVEL;
    const type = value.campaignType ?? typeOfCategory(category);
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    if (typeOfCategory(category) !== type) issue(["category"], "Choose a category that belongs to the campaign type.");
    if (value.sponsorSurface && !surfacesFor(type).includes(value.sponsorSurface)) {
      issue(["sponsorSurface"], "That item is not available for this campaign type.");
    }
    if (value.surfaceLayout) {
      if (!value.sponsorSurface) issue(["surfaceLayout"], "Choose an item before saving a custom spot layout.");
      else if (!parseSurfaceLayout(value.surfaceLayout, value.spots.length)) {
        issue(["surfaceLayout"], "The surface layout must match the number of spots.");
      }
    }
    if (isTravel(category)) {
      const name = value.eventName?.trim() ?? "";
      if (name.length < 2) issue(["eventName"], "Enter the event name.");
      else if (name.length > 80) issue(["eventName"], "Event name must be 80 characters or fewer.");
      if ((value.eventUrl?.trim().length ?? 0) < 8) issue(["eventUrl"], "Enter the event URL.");
      if ((value.location?.trim().length ?? 0) < 2) issue(["location"], "Enter the location.");
      if (value.purpose.trim().length < 10) issue(["purpose"], "Describe the trip in a sentence or two.");
      if (!value.budgetUsdc?.trim()) issue(["budgetUsdc"], "Enter a budget in USDC.");
      if ((value.deadline?.trim().length ?? 0) < 4) issue(["deadline"], "Enter a deadline.");
      if ((value.evidenceUrl?.trim().length ?? 0) < 8) issue(["evidenceUrl"], "Enter a public eligibility link.");
      if ((value.releaseCondition?.trim().length ?? 0) < 10) issue(["releaseCondition"], "Describe when the sponsor should release the USDC.");
      if (value.spots.length > 12) issue(["spots"], "A campaign can have at most 12 spots.");
      value.spots.forEach((spot, index) => {
        if ((spot.covers?.trim().length ?? 0) < 2) issue(["spots", index, "covers"], "Describe what this spot covers.");
        if ((spot.sponsorGets?.trim().length ?? 0) < 2) issue(["spots", index, "sponsorGets"], "Describe what the sponsor gets.");
      });
    } else {
      if ((value.title?.trim().length ?? 0) < 2) issue(["title"], "Enter a title.");
      if (value.purpose.trim().length < 10) issue(["purpose"], "Describe the campaign in a sentence or two.");
      if (value.spots.length > 10) issue(["spots"], "A campaign can have at most 10 milestones.");
      value.spots.forEach((spot, index) => {
        if ((spot.releaseCondition?.trim().length ?? 0) < 4) issue(["spots", index, "releaseCondition"], "Describe when this milestone is released.");
        if (!spotProofs(spot)) issue(["spots", index, "proofTypes"], "Choose at least one type of proof.");
      });
    }
  });

const ownershipSchema = z.object({
  message: z.string().trim().min(1, OWNERSHIP_MESSAGE).max(800, OWNERSHIP_MESSAGE),
  signature: z.string().trim().min(1, OWNERSHIP_MESSAGE).max(400, OWNERSHIP_MESSAGE),
  token: z.string().trim().min(1, OWNERSHIP_MESSAGE).max(200, OWNERSHIP_MESSAGE),
});

const createCampaignRequestSchema = createCampaignSchema.extend({
  ownership: ownershipSchema,
});

export type CreateCampaignInput = z.input<typeof createCampaignSchema>;
export type OwnershipProof = z.infer<typeof ownershipSchema>;

export function parseCreateCampaign(body: unknown): { input: CreateCampaignInput; ownership: OwnershipProof } {
  const parsed = createCampaignRequestSchema.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues
      .map((issue) => (issue.path[0] === "ownership" ? OWNERSHIP_MESSAGE : issue.message))
      .join(" ");
    throw new AppError("INVALID_CAMPAIGN", message || "Check the campaign form and try again.", 400);
  }
  const { ownership, ...input } = parsed.data;
  return { input, ownership };
}

/** Validates a campaign form and turns it into the rows to store. Shared by create and edit. */
export function buildCampaignValues(input: CreateCampaignInput, now: Date) {
  const category: Category = input.category ?? TRAVEL;
  const campaignType = input.campaignType ?? typeOfCategory(category);
  const travel = isTravel(category);
  let builderAddress: string;
  try {
    builderAddress = assertPublicKey(input.builderAddress, "Builder address");
  } catch {
    throw new AppError("INVALID_ADDRESS", "Enter a valid Stellar address (starts with G, 56 characters).", 400);
  }
  const eventUrl = travel ? assertHttpUrl(input.eventUrl ?? "", "Event URL") : null;
  const evidenceUrl = travel ? assertHttpUrl(input.evidenceUrl ?? "", "Eligibility evidence URL") : null;
  const coverUrl = input.coverUrl?.trim() ? assertImageUrl(input.coverUrl, "Cover image URL", "cover image") : null;
  const videoUrl = input.videoUrl === undefined ? undefined : assertVideoUrl(input.videoUrl);
  const galleryImages = input.galleryImages === undefined ? undefined : assertGallery(input.galleryImages);
  const attachments = input.attachments === undefined ? undefined : assertAttachments(input.attachments);
  let deadline: Date | null = null;
  if (travel || input.deadline?.trim()) {
    const deadlineMessage = deadlineIssue(input.deadline ?? "", now.getTime());
    if (deadlineMessage) throw new AppError("INVALID_DEADLINE", deadlineMessage, 400, "deadline");
    deadline = new Date(input.deadline ?? "");
  }

  const priced = input.spots.map((spot, index) => {
    const issue = campaignUsdcIssue(spot.priceUsdc, "price");
    if (issue) throw new AppError("INVALID_AMOUNT", issue, 400, `spot-${index}-price`);
    const name = spot.name.trim();
    return {
      name,
      covers: travel ? (spot.covers ?? "").trim() : name,
      sponsorGets: travel ? (spot.sponsorGets ?? "").trim() : "",
      perk: travel ? (spot.sponsorGets ?? "").trim() : "",
      releaseCondition: spot.releaseCondition?.trim() || null,
      proofType: spotProofs(spot),
      priceUsdc: formatCents(toCents(spot.priceUsdc.trim())),
    };
  });
  const missing = priced.reduce((sum, spot) => sum + toCents(spot.priceUsdc), 0n);
  let budget = missing;
  if (travel) {
    const budgetIssue = campaignUsdcIssue(input.budgetUsdc ?? "", "budget");
    if (budgetIssue) throw new AppError("INVALID_AMOUNT", budgetIssue, 400, "budgetUsdc");
    budget = toCents((input.budgetUsdc ?? "").trim());
    if (budget < missing) {
      throw new AppError(
        "BUDGET_TOO_SMALL",
        "The trip budget must be at least the sum of the spot prices. The budget is the whole trip; the spots are the amount still missing.",
        400,
        "budgetUsdc",
      );
    }
  }
  const title = (travel ? input.eventName : input.title)?.trim() ?? "";
  return {
    category,
    campaignType,
    sponsorSurface: input.sponsorSurface ?? null,
    surfaceLayout: storedLayout(input.sponsorSurface ?? null, input.surfaceLayout, input.spots.length),
    travel,
    builderAddress,
    title,
    coverUrl,
    videoUrl,
    galleryImages,
    attachments,
    eventUrl,
    evidenceUrl,
    deadline,
    priced,
    budget,
    missing,
  };
}

function storedLayout(surface: string | null, layout: Cell[] | null | undefined, count: number): Cell[] | null {
  if (!surface || !layout) return null;
  return parseSurfaceLayout(layout, count);
}

export async function createCampaign(
  db: Database,
  input: CreateCampaignInput,
  options: { network: NetworkName; isExample?: boolean; now?: Date; slug?: string; readOracle?: () => Promise<OraclePrices> },
): Promise<{ campaign: Campaign; spots: Spot[] }> {
  const now = options.now ?? new Date();
  const { category, campaignType, sponsorSurface, surfaceLayout, travel, builderAddress, title, coverUrl, videoUrl, galleryImages, attachments, eventUrl, evidenceUrl, deadline, priced, budget, missing } =
    buildCampaignValues(input, now);

  const created = await db.transaction(async (tx) => {
    const [campaign] = await tx
      .insert(campaigns)
      .values({
        slug: options.slug ?? campaignSlug(title),
        builderName: input.builderName.trim(),
        builderAddress,
        campaignType,
        category,
        title,
        coverUrl,
        videoUrl: videoUrl ?? null,
        galleryImages: galleryImages ?? [],
        attachments: attachments ?? [],
        sponsorSurface,
        surfaceLayout,
        eventName: travel ? title : null,
        eventUrl,
        location: input.location?.trim() || null,
        purpose: input.purpose.trim(),
        budgetUsdc: formatCents(budget),
        missingAmountUsdc: formatCents(missing),
        deadline,
        evidenceUrl,
        releaseCondition: travel ? (input.releaseCondition ?? "").trim() : null,
        network: options.network,
        isExample: options.isExample ?? false,
      })
      .returning();
    if (!campaign) throw new AppError("INTERNAL", "The campaign was not saved.", 500);

    const createdSpots = await tx
      .insert(spots)
      .values(
        priced.map((spot, index) => ({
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
      )
      .returning();
    return { campaign, spots: createdSpots };
  });
  // After the commit and never fatal: the oracle is re-read on the server, and a missing table must not block creation.
  await recordCampaignFxSnapshot(db, created.campaign.id, input.budgetCurrency, options.readOracle ?? (() => cachedOraclePrices()));
  return created;
}

export async function listCampaigns(db: Database): Promise<Campaign[]> {
  return db.select().from(campaigns).orderBy(campaigns.createdAt);
}

export async function findCampaignBySlug(db: Database, slug: string): Promise<Campaign | undefined> {
  const [campaign] = await db.select().from(campaigns).where(eq(campaigns.slug, slug)).limit(1);
  return campaign;
}
