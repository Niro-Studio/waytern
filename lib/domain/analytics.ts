import { desc, eq, inArray, isNotNull, and } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { campaigns, chainTransactions, profiles, sponsorships, spots } from "@/lib/db/schema";
import { formatCents, formatOnchainAmount, sumCents } from "@/lib/money";

export const SPOT_STATES = ["available", "pending", "funded", "approved", "disbursed"] as const;
const RAISED = new Set(["funded", "approved", "disbursed"]);

export type AnalyticsSpotRow = { campaignId: string; campaignType: string; category: string; status: string; priceUsdc: string };
export type AnalyticsCampaignRow = { id: string; campaignType: string; category: string; status: string };

export type VolumeRow = { key: string; campaigns: number; volumeUsdc: string };

export type Analytics = {
  network: string;
  kpis: {
    raisedUsdc: string;
    releasedUsdc: string;
    activeCampaigns: number;
    fundedSpots: number;
    uniqueSponsors: number;
    profiles: number;
  };
  byType: VolumeRow[];
  byCategory: VolumeRow[];
  funnel: { status: (typeof SPOT_STATES)[number]; count: number }[];
  activity: {
    hash: string;
    operation: string;
    amountUsdc: string | null;
    campaignSlug: string;
    campaignTitle: string;
    createdAt: string;
    explorerUrl: string;
  }[];
  escrowContracts: string[];
};

/** Pure aggregation over rows read from Postgres. Cancelled campaigns never count as active and hold no funds. */
export function aggregateAnalytics(input: {
  network: string;
  campaigns: AnalyticsCampaignRow[];
  spots: AnalyticsSpotRow[];
  sponsorAddresses: string[];
  profileCount: number;
  activity: Analytics["activity"];
  escrowContracts: string[];
}): Analytics {
  const active = input.campaigns.filter((campaign) => campaign.status === "active");
  const activeIds = new Set(active.map((campaign) => campaign.id));
  const liveSpots = input.spots.filter((spot) => activeIds.has(spot.campaignId));
  const raisedSpots = liveSpots.filter((spot) => RAISED.has(spot.status));

  const group = (pick: (row: { campaignType: string; category: string }) => string): VolumeRow[] => {
    const map = new Map<string, { campaigns: number; amounts: string[] }>();
    for (const campaign of active) {
      const key = pick(campaign);
      const entry = map.get(key) ?? { campaigns: 0, amounts: [] };
      entry.campaigns += 1;
      map.set(key, entry);
    }
    for (const spot of raisedSpots) {
      const key = pick(spot);
      const entry = map.get(key) ?? { campaigns: 0, amounts: [] };
      entry.amounts.push(spot.priceUsdc);
      map.set(key, entry);
    }
    return [...map.entries()]
      .map(([key, value]) => ({ key, campaigns: value.campaigns, volumeUsdc: formatCents(sumCents(value.amounts)) }))
      .sort((a, b) => b.campaigns - a.campaigns || a.key.localeCompare(b.key));
  };

  return {
    network: input.network,
    kpis: {
      raisedUsdc: formatCents(sumCents(raisedSpots.map((spot) => spot.priceUsdc))),
      releasedUsdc: formatCents(sumCents(liveSpots.filter((spot) => spot.status === "disbursed").map((spot) => spot.priceUsdc))),
      activeCampaigns: active.length,
      fundedSpots: raisedSpots.length,
      uniqueSponsors: new Set(input.sponsorAddresses).size,
      profiles: input.profileCount,
    },
    byType: group((row) => row.campaignType),
    byCategory: group((row) => row.category),
    funnel: SPOT_STATES.map((status) => ({ status, count: liveSpots.filter((spot) => spot.status === status).length })),
    activity: input.activity,
    escrowContracts: [...new Set(input.escrowContracts)],
  };
}

export async function loadAnalytics(db: Database, network: string): Promise<Analytics> {
  const campaignRows = await db
    .select({ id: campaigns.id, campaignType: campaigns.campaignType, category: campaigns.category, status: campaigns.status })
    .from(campaigns)
    .where(eq(campaigns.network, network));
  const spotRows = await db
    .select({
      campaignId: spots.campaignId,
      campaignType: campaigns.campaignType,
      category: campaigns.category,
      status: spots.status,
      priceUsdc: spots.priceUsdc,
    })
    .from(spots)
    .innerJoin(campaigns, eq(campaigns.id, spots.campaignId))
    .where(eq(campaigns.network, network));
  const backing = await db
    .select({ sponsorAddress: sponsorships.sponsorAddress, escrowContractId: sponsorships.escrowContractId })
    .from(sponsorships)
    .innerJoin(spots, eq(spots.id, sponsorships.spotId))
    .innerJoin(campaigns, eq(campaigns.id, spots.campaignId))
    .where(and(inArray(sponsorships.status, ["funded", "approved", "disbursed"]), eq(campaigns.network, network)));
  const live = await db
    .select({ escrowContractId: sponsorships.escrowContractId })
    .from(sponsorships)
    .innerJoin(spots, eq(spots.id, sponsorships.spotId))
    .innerJoin(campaigns, eq(campaigns.id, spots.campaignId))
    .where(and(inArray(sponsorships.status, ["funded", "approved"]), isNotNull(sponsorships.escrowContractId), eq(campaigns.network, network)));
  const profileRows = await db.select({ address: profiles.address }).from(profiles);
  const txRows = await db
    .select({
      hash: chainTransactions.hash,
      operation: chainTransactions.operation,
      amountUsdc: chainTransactions.amountUsdc,
      explorerUrl: chainTransactions.explorerUrl,
      createdAt: chainTransactions.createdAt,
      slug: campaigns.slug,
      title: campaigns.title,
    })
    .from(chainTransactions)
    .innerJoin(sponsorships, eq(sponsorships.id, chainTransactions.sponsorshipId))
    .innerJoin(spots, eq(spots.id, sponsorships.spotId))
    .innerJoin(campaigns, eq(campaigns.id, spots.campaignId))
    .where(and(eq(chainTransactions.status, "verified"), eq(campaigns.network, network)))
    .orderBy(desc(chainTransactions.createdAt))
    .limit(10);

  return aggregateAnalytics({
    network,
    campaigns: campaignRows,
    spots: spotRows,
    sponsorAddresses: backing.map((row) => row.sponsorAddress),
    profileCount: profileRows.length,
    activity: txRows.map((row) => ({
      hash: row.hash,
      operation: row.operation,
      amountUsdc: row.amountUsdc ? formatOnchainAmount(row.amountUsdc) : null,
      campaignSlug: row.slug,
      campaignTitle: row.title,
      createdAt: row.createdAt.toISOString(),
      explorerUrl: row.explorerUrl,
    })),
    escrowContracts: live.map((row) => row.escrowContractId).filter((id): id is string => Boolean(id)).slice(0, 5),
  });
}
