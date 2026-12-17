import { and, asc, eq, inArray } from "drizzle-orm";
import { spots, sponsorships, type Sponsorship, type Spot } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { sumCents, formatCents } from "@/lib/money";

export type GroupMember = { sponsorship: Sponsorship; spot: Spot };

const ACTIVE = ["pending", "funded", "approved", "disbursed"];

/**
 * Every sponsorship that shares one escrow contract with this one. A single-release sponsorship is a group of one.
 * A multi-release escrow holds one milestone per spot of the campaign, all for the same sponsor wallet.
 */
export async function loadGroup(db: Database, sponsorship: Sponsorship, spot: Spot): Promise<GroupMember[]> {
  if (sponsorship.escrowMode !== "multi") return [{ sponsorship, spot }];
  const rows = await db
    .select({ sponsorship: sponsorships, spot: spots })
    .from(sponsorships)
    .innerJoin(spots, eq(spots.id, sponsorships.spotId))
    .where(
      and(
        eq(spots.campaignId, spot.campaignId),
        eq(sponsorships.escrowMode, "multi"),
        eq(sponsorships.sponsorAddress, sponsorship.sponsorAddress),
        inArray(sponsorships.status, ACTIVE),
      ),
    )
    .orderBy(asc(sponsorships.milestoneIndex));
  return rows.length ? rows : [{ sponsorship, spot }];
}

export function groupTotal(group: GroupMember[]): string {
  return formatCents(sumCents(group.map((member) => member.spot.priceUsdc)));
}
