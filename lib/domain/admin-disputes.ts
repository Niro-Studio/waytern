import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { getNetwork } from "@/lib/config";
import type { Database } from "@/lib/db/client";
import { campaigns, chainTransactions, spots, sponsorships } from "@/lib/db/schema";
import { formatCampaignUsdc, formatCents, sumCents } from "@/lib/money";

export type AdminDispute = {
  id: string;
  campaignSlug: string;
  spotId: string;
  campaignTitle: string;
  spotName: string;
  priceUsdc: string;
  disputeReason: string | null;
  evidenceUrl: string | null;
  sponsorAddress: string;
  creatorAddress: string;
  resolverAddress: string;
  escrowContractId: string | null;
  escrowUrl: string | null;
  disputeTxHash: string | null;
  disputeTxUrl: string | null;
  disputedAt: string;
  resolution: "refund" | "release" | null;
  resolvedAt: string | null;
  resolveTxHash: string | null;
  resolveTxUrl: string | null;
};

export type AdminDisputes = {
  network: string;
  open: AdminDispute[];
  resolved: AdminDispute[];
  openCount: number;
  resolvedCount: number;
  inDisputeUsdc: string;
};

/**
 * Every dispute on the active Stellar network. A dispute is a sponsorship with `disputedAt` set;
 * it stays open until the resolver settles it on chain (`resolution` set).
 */
export async function loadAdminDisputes(db: Database, networkName: string = getNetwork().name): Promise<AdminDisputes> {
  const explorer = getNetwork().explorerUrl;
  const rows = await db
    .select({ sponsorship: sponsorships, spot: spots, campaign: campaigns })
    .from(sponsorships)
    .innerJoin(spots, eq(spots.id, sponsorships.spotId))
    .innerJoin(campaigns, eq(campaigns.id, spots.campaignId))
    .where(and(isNotNull(sponsorships.disputedAt), eq(sponsorships.network, networkName), eq(campaigns.network, networkName)))
    .orderBy(asc(sponsorships.disputedAt));

  const txs = rows.length
    ? await db
        .select()
        .from(chainTransactions)
        .where(
          and(
            inArray(chainTransactions.sponsorshipId, rows.map((row) => row.sponsorship.id)),
            inArray(chainTransactions.operation, ["dispute", "resolve"]),
            eq(chainTransactions.status, "verified"),
          ),
        )
        .orderBy(desc(chainTransactions.createdAt))
    : [];

  const all: AdminDispute[] = rows.map(({ sponsorship, spot, campaign }) => {
    const dispute = txs.find((tx) => tx.sponsorshipId === sponsorship.id && tx.operation === "dispute");
    const resolve = txs.find((tx) => tx.sponsorshipId === sponsorship.id && tx.operation === "resolve");
    const resolution = sponsorship.resolution === "refund" || sponsorship.resolution === "release" ? sponsorship.resolution : null;
    return {
      id: sponsorship.id,
      campaignSlug: campaign.slug,
      spotId: spot.id,
      campaignTitle: campaign.title,
      spotName: spot.name,
      priceUsdc: formatCampaignUsdc(spot.priceUsdc),
      disputeReason: sponsorship.disputeReason,
      evidenceUrl: sponsorship.evidenceUrl ?? campaign.evidenceUrl,
      sponsorAddress: sponsorship.sponsorAddress,
      creatorAddress: campaign.builderAddress,
      resolverAddress: sponsorship.disputeResolverAddress,
      escrowContractId: sponsorship.escrowContractId,
      escrowUrl: sponsorship.escrowContractId ? `${explorer}/contract/${sponsorship.escrowContractId}` : null,
      disputeTxHash: dispute?.hash ?? null,
      disputeTxUrl: dispute?.explorerUrl ?? null,
      disputedAt: sponsorship.disputedAt!.toISOString(),
      resolution,
      resolvedAt: sponsorship.resolvedAt ? sponsorship.resolvedAt.toISOString() : null,
      resolveTxHash: resolve?.hash ?? null,
      resolveTxUrl: resolve?.explorerUrl ?? null,
    };
  });

  const open = all.filter((item) => item.resolution === null);
  const resolved = all
    .filter((item) => item.resolution !== null)
    .sort((a, b) => (b.resolvedAt ?? b.disputedAt).localeCompare(a.resolvedAt ?? a.disputedAt));
  return {
    network: networkName,
    open,
    resolved,
    openCount: open.length,
    resolvedCount: resolved.length,
    inDisputeUsdc: formatCampaignUsdc(formatCents(sumCents(open.map((item) => item.priceUsdc)))),
  };
}
