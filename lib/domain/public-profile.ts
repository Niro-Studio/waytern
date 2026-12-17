import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { campaigns, chainTransactions, sponsorships, spots } from "@/lib/db/schema";
import { getProfile, type ProfileView } from "@/lib/domain/profiles";
import { campaignProgress } from "@/lib/domain/progress";
import { formatCampaignUsdc } from "@/lib/money";

export type PublicProfile = {
  address: string;
  profile: ProfileView | null;
  campaigns: { slug: string; title: string; category: string; raised: string; total: string; percent: number }[];
  sponsored: { id: string; spotName: string; campaignSlug: string; campaignTitle: string; priceUsdc: string; txUrl: string | null }[];
};

/** Public data for /u/[address]. Cancelled campaigns and unfunded reservations never show. */
export async function loadPublicProfile(db: Database, address: string): Promise<PublicProfile> {
  const profile = await getProfile(db, address);
  const built = await db
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.builderAddress, address), eq(campaigns.status, "active")))
    .orderBy(desc(campaigns.createdAt));
  const cards = [];
  for (const campaign of built) {
    const rows = await db.select().from(spots).where(eq(spots.campaignId, campaign.id)).orderBy(asc(spots.sortOrder));
    const progress = campaignProgress(rows);
    cards.push({
      slug: campaign.slug,
      title: campaign.title,
      category: campaign.category,
      raised: progress.raised,
      total: progress.total,
      percent: progress.percent,
    });
  }
  const funded = await db
    .select({ sponsorship: sponsorships, spot: spots, campaign: campaigns })
    .from(sponsorships)
    .innerJoin(spots, eq(spots.id, sponsorships.spotId))
    .innerJoin(campaigns, eq(campaigns.id, spots.campaignId))
    .where(and(eq(sponsorships.sponsorAddress, address), inArray(sponsorships.status, ["funded", "approved", "disbursed"])))
    .orderBy(desc(sponsorships.createdAt));
  const sponsored = [];
  for (const row of funded) {
    const [tx] = await db
      .select({ url: chainTransactions.explorerUrl })
      .from(chainTransactions)
      .where(and(eq(chainTransactions.sponsorshipId, row.sponsorship.id), eq(chainTransactions.status, "verified")))
      .orderBy(desc(chainTransactions.createdAt))
      .limit(1);
    sponsored.push({
      id: row.sponsorship.id,
      spotName: row.spot.name,
      campaignSlug: row.campaign.slug,
      campaignTitle: row.campaign.title,
      priceUsdc: formatCampaignUsdc(row.spot.priceUsdc),
      txUrl: tx?.url ?? null,
    });
  }
  return { address, profile, campaigns: cards, sponsored };
}
