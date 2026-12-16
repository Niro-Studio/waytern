import { eq } from "drizzle-orm";
import { z } from "zod";
import { campaigns, spots, type Campaign, type Spot } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { AppError } from "@/lib/errors";
import { assertHttpUrl } from "@/lib/http";
import { campaignSlug } from "@/lib/ids";
import { assertPositiveUsdc, formatUsdc, toStroops } from "@/lib/money";
import { assertPublicKey } from "@/lib/stellar/addresses";
import type { NetworkName } from "@/lib/config";

const spotInput = z.object({
  name: z.string().trim().min(2).max(80),
  perk: z.string().trim().min(2).max(280),
  priceUsdc: z.string().trim().min(1).max(24),
});

export const createCampaignSchema = z.object({
  builderName: z.string().trim().min(2).max(80),
  builderAddress: z.string().trim().min(56).max(56),
  eventName: z.string().trim().min(2).max(140),
  eventUrl: z.string().trim().min(8).max(500),
  location: z.string().trim().min(2).max(140),
  purpose: z.string().trim().min(10).max(2000),
  budgetUsdc: z.string().trim().min(1).max(24),
  deadline: z.string().trim().min(4),
  evidenceUrl: z.string().trim().min(8).max(500),
  releaseCondition: z.string().trim().min(10).max(1000),
  spots: z.array(spotInput).min(1).max(12),
});

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;

export function parseCreateCampaign(body: unknown): CreateCampaignInput {
  const parsed = createCampaignSchema.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues.map((issue) => issue.message).join(" ");
    throw new AppError("INVALID_CAMPAIGN", message || "Check the campaign form and try again.", 400);
  }
  return parsed.data;
}

export async function createCampaign(
  db: Database,
  input: CreateCampaignInput,
  options: { network: NetworkName; isExample?: boolean; now?: Date; slug?: string },
): Promise<{ campaign: Campaign; spots: Spot[] }> {
  const now = options.now ?? new Date();
  const builderAddress = assertPublicKey(input.builderAddress, "Builder address");
  const eventUrl = assertHttpUrl(input.eventUrl, "Event URL");
  const evidenceUrl = assertHttpUrl(input.evidenceUrl, "Eligibility evidence URL");
  const deadline = new Date(input.deadline);
  if (Number.isNaN(deadline.getTime())) {
    throw new AppError("INVALID_DEADLINE", "The deadline is not a valid date.", 400);
  }
  if (deadline.getTime() <= now.getTime()) {
    throw new AppError("INVALID_DEADLINE", "The deadline must be in the future.", 400);
  }

  const priced = input.spots.map((spot) => ({
    name: spot.name.trim(),
    perk: spot.perk.trim(),
    priceUsdc: assertPositiveUsdc(spot.priceUsdc),
  }));
  const missing = priced.reduce((sum, spot) => sum + toStroops(spot.priceUsdc), 0n);
  const budget = toStroops(assertPositiveUsdc(input.budgetUsdc));
  if (budget < missing) {
    throw new AppError(
      "BUDGET_TOO_SMALL",
      "The trip budget must be at least the sum of the spot prices. The budget is the whole trip; the spots are the amount still missing.",
      400,
    );
  }

  return db.transaction(async (tx) => {
    const [campaign] = await tx
      .insert(campaigns)
      .values({
        slug: options.slug ?? campaignSlug(input.eventName),
        builderName: input.builderName.trim(),
        builderAddress,
        eventName: input.eventName.trim(),
        eventUrl,
        location: input.location.trim(),
        purpose: input.purpose.trim(),
        budgetUsdc: formatUsdc(budget),
        missingAmountUsdc: formatUsdc(missing),
        deadline,
        evidenceUrl,
        releaseCondition: input.releaseCondition.trim(),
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
          priceUsdc: spot.priceUsdc,
          sortOrder: index,
          status: "available" as const,
        })),
      )
      .returning();
    return { campaign, spots: createdSpots };
  });
}

export async function listCampaigns(db: Database): Promise<Campaign[]> {
  return db.select().from(campaigns).orderBy(campaigns.createdAt);
}

export async function findCampaignBySlug(db: Database, slug: string): Promise<Campaign | undefined> {
  const [campaign] = await db.select().from(campaigns).where(eq(campaigns.slug, slug)).limit(1);
  return campaign;
}
