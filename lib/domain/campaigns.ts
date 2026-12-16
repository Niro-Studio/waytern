import { eq } from "drizzle-orm";
import { z } from "zod";
import { campaigns, spots, type Campaign, type Spot } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { AppError } from "@/lib/errors";
import { assertHttpUrl } from "@/lib/http";
import { campaignSlug } from "@/lib/ids";
import { campaignUsdcIssue, formatUsdc, toStroops } from "@/lib/money";
import { assertPublicKey } from "@/lib/stellar/addresses";
import type { NetworkName } from "@/lib/config";

const ADDRESS_MESSAGE = "Enter a valid Stellar address (starts with G, 56 characters).";
const OWNERSHIP_MESSAGE = "Sign with the wallet that owns this Stellar address.";

const spotInput = z.object({
  name: z.string().trim().min(2, "Enter a spot name.").max(80, "Spot names must be 80 characters or fewer."),
  covers: z.string().trim().min(2, "Describe what this spot covers.").max(280, "What the spot covers must be 280 characters or fewer."),
  sponsorGets: z.string().trim().min(2, "Describe what the sponsor gets.").max(280, "What the sponsor gets must be 280 characters or fewer."),
  priceUsdc: z.string().trim().min(1, "Enter a spot price in USDC.").max(24, "Enter a spot price in USDC."),
});

export const createCampaignSchema = z.object({
  builderName: z.string().trim().min(2, "Enter your name.").max(80, "Name must be 80 characters or fewer."),
  builderAddress: z.string().trim().regex(/^G[A-Z2-7]{55}$/, ADDRESS_MESSAGE),
  eventName: z.string().trim().min(2, "Enter the event name.").max(80, "Event name must be 80 characters or fewer."),
  eventUrl: z.string().trim().min(8, "Enter the event URL.").max(500, "Event URL must be 500 characters or fewer."),
  location: z.string().trim().min(2, "Enter the location.").max(80, "Location must be 80 characters or fewer."),
  purpose: z.string().trim().min(10, "Describe the trip in a sentence or two.").max(2000, "The description must be 2000 characters or fewer."),
  budgetUsdc: z.string().trim().min(1, "Enter a budget in USDC.").max(24, "Enter a budget in USDC."),
  deadline: z.string().trim().min(4, "Enter a deadline."),
  evidenceUrl: z.string().trim().min(8, "Enter a public eligibility link.").max(500, "The eligibility link must be 500 characters or fewer."),
  releaseCondition: z.string().trim().min(10, "Describe when the sponsor should release the USDC.").max(1000, "The release condition must be 1000 characters or fewer."),
  spots: z.array(spotInput).min(1, "Add at least one spot.").max(12, "A campaign can have at most 12 spots."),
});

const ownershipSchema = z.object({
  message: z.string().trim().min(1, OWNERSHIP_MESSAGE).max(800, OWNERSHIP_MESSAGE),
  signature: z.string().trim().min(1, OWNERSHIP_MESSAGE).max(400, OWNERSHIP_MESSAGE),
  token: z.string().trim().min(1, OWNERSHIP_MESSAGE).max(200, OWNERSHIP_MESSAGE),
});

const createCampaignRequestSchema = createCampaignSchema.extend({
  ownership: ownershipSchema,
});

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;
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

export async function createCampaign(
  db: Database,
  input: CreateCampaignInput,
  options: { network: NetworkName; isExample?: boolean; now?: Date; slug?: string },
): Promise<{ campaign: Campaign; spots: Spot[] }> {
  const now = options.now ?? new Date();
  let builderAddress: string;
  try {
    builderAddress = assertPublicKey(input.builderAddress, "Builder address");
  } catch {
    throw new AppError("INVALID_ADDRESS", "Enter a valid Stellar address (starts with G, 56 characters).", 400);
  }
  const eventUrl = assertHttpUrl(input.eventUrl, "Event URL");
  const evidenceUrl = assertHttpUrl(input.evidenceUrl, "Eligibility evidence URL");
  const deadline = new Date(input.deadline);
  if (Number.isNaN(deadline.getTime())) {
    throw new AppError("INVALID_DEADLINE", "The deadline is not a valid date.", 400);
  }
  if (deadline.getTime() <= now.getTime()) {
    throw new AppError("INVALID_DEADLINE", "The deadline must be in the future.", 400);
  }

  const priced = input.spots.map((spot, index) => {
    const issue = campaignUsdcIssue(spot.priceUsdc, "price");
    if (issue) throw new AppError("INVALID_AMOUNT", issue, 400, `spot-${index}-price`);
    return {
      name: spot.name.trim(),
      covers: spot.covers.trim(),
      sponsorGets: spot.sponsorGets.trim(),
      perk: spot.sponsorGets.trim(),
      priceUsdc: formatUsdc(toStroops(spot.priceUsdc.trim())),
    };
  });
  const missing = priced.reduce((sum, spot) => sum + toStroops(spot.priceUsdc), 0n);
  const budgetIssue = campaignUsdcIssue(input.budgetUsdc, "budget");
  if (budgetIssue) throw new AppError("INVALID_AMOUNT", budgetIssue, 400, "budgetUsdc");
  const budget = toStroops(input.budgetUsdc.trim());
  if (budget < missing) {
    throw new AppError(
      "BUDGET_TOO_SMALL",
      "The trip budget must be at least the sum of the spot prices. The budget is the whole trip; the spots are the amount still missing.",
      400,
      "budgetUsdc",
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
          covers: spot.covers,
          sponsorGets: spot.sponsorGets,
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
