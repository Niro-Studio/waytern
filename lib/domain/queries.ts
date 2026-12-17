import { asc, desc, eq } from "drizzle-orm";
import { campaigns, chainTransactions, spots, sponsorships, type Campaign } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { campaignProgress, type Progress } from "@/lib/domain/progress";
import { reconcileSpot, type ChainProbe } from "@/lib/domain/reserve";
import { formatCampaignUsdc, formatUsdc } from "@/lib/money";
import { normalizeKind, type CampaignType, type Category } from "@/lib/categories";

export type TxView = {
  operation: string;
  hash: string;
  status: string;
  explorerUrl: string;
  amountUsdc: string | null;
  createdAt: string;
};

export type SponsorshipView = {
  id: string;
  status: string;
  sponsorAddress: string;
  sponsorName: string | null;
  sponsorUrl: string | null;
  sponsorLogoUrl: string | null;
  escrowContractId: string | null;
  evidenceUrl: string | null;
  reservedUntil: string;
  approverAddress: string;
  releaseSignerAddress: string;
  receiverAddress: string;
  disputeResolverAddress: string;
  platformAddress: string;
};

export type SpotView = {
  id: string;
  name: string;
  covers: string;
  sponsorGets: string;
  releaseCondition: string | null;
  proofType: string | null;
  priceUsdc: string;
  status: string;
  sortOrder: number;
  sponsorship: SponsorshipView | null;
  transactions: TxView[];
};

export type ActivityView = {
  operation: string;
  hash: string;
  status: string;
  explorerUrl: string;
  amountUsdc: string | null;
  createdAt: string;
  spotName: string;
  sponsorAddress: string;
};

export type CampaignView = {
  id: string;
  slug: string;
  builderName: string;
  builderAddress: string;
  campaignType: CampaignType;
  category: Category;
  title: string;
  coverUrl: string | null;
  eventName: string;
  eventUrl: string | null;
  location: string | null;
  purpose: string;
  budgetUsdc: string;
  missingAmountUsdc: string;
  deadline: string | null;
  evidenceUrl: string | null;
  releaseCondition: string | null;
  network: string;
  isExample: boolean;
  spots: SpotView[];
  activity: ActivityView[];
  progress: Progress;
  warning: string | null;
};

const OPEN = ["pending", "funded", "approved", "disbursed"];

export async function loadCampaign(db: Database, slug: string, probe: ChainProbe): Promise<CampaignView | null> {
  const [campaign] = await db.select().from(campaigns).where(eq(campaigns.slug, slug)).limit(1);
  if (!campaign) return null;
  let warning: string | null = null;
  const initialSpots = await db.select().from(spots).where(eq(spots.campaignId, campaign.id));
  for (const spot of initialSpots) {
    if (spot.status !== "pending") continue;
    try {
      await reconcileSpot(db, spot.id, probe);
    } catch {
      warning = "A pending reservation could not be checked on Stellar, so it was left unchanged.";
    }
  }
  return buildCampaignView(db, campaign, warning);
}

export async function loadSpot(
  db: Database,
  slug: string,
  spotId: string,
  probe: ChainProbe,
): Promise<{ campaign: CampaignView; spot: SpotView } | null> {
  const campaign = await loadCampaign(db, slug, probe);
  if (!campaign) return null;
  const spot = campaign.spots.find((item) => item.id === spotId);
  if (!spot) return null;
  return { campaign, spot };
}

export type CardSpot = { name: string; status: string };

export async function listCampaignCards(db: Database): Promise<Array<Campaign & { progress: Progress; spots: CardSpot[] }>> {
  const rows = await db.select().from(campaigns).orderBy(desc(campaigns.createdAt));
  const cards = [];
  for (const campaign of rows) {
    const spotRows = await db
      .select()
      .from(spots)
      .where(eq(spots.campaignId, campaign.id))
      .orderBy(asc(spots.sortOrder));
    cards.push({
      ...campaign,
      progress: campaignProgress(spotRows),
      spots: spotRows.map((spot) => ({ name: spot.name, status: spot.status })),
    });
  }
  return cards;
}

export async function loadAccount(db: Database, address: string) {
  const built = await db.select().from(campaigns).where(eq(campaigns.builderAddress, address)).orderBy(desc(campaigns.createdAt));
  const sponsored = await db
    .select({
      sponsorship: sponsorships,
      spot: spots,
      campaign: campaigns,
    })
    .from(sponsorships)
    .innerJoin(spots, eq(spots.id, sponsorships.spotId))
    .innerJoin(campaigns, eq(campaigns.id, spots.campaignId))
    .where(eq(sponsorships.sponsorAddress, address))
    .orderBy(desc(sponsorships.createdAt));
  return {
    campaigns: await Promise.all(
      built.map(async (campaign) => {
        const rows = await db.select().from(spots).where(eq(spots.campaignId, campaign.id)).orderBy(asc(spots.sortOrder));
        const progress = campaignProgress(rows);
        return {
          slug: campaign.slug,
          eventName: campaign.title,
          isExample: campaign.isExample,
          network: campaign.network,
          category: campaign.category,
          raised: progress.raised,
          total: progress.total,
          percent: progress.percent,
          spots: rows.map((spot) => ({ name: spot.name, status: spot.status, priceUsdc: formatCampaignUsdc(spot.priceUsdc) })),
        };
      }),
    ),
    sponsorships: sponsored.map((row) => ({
      id: row.sponsorship.id,
      status: row.sponsorship.status,
      spotName: row.spot.name,
      priceUsdc: formatCampaignUsdc(row.spot.priceUsdc),
      campaignSlug: row.campaign.slug,
      spotId: row.spot.id,
      eventName: row.campaign.title,
      escrowContractId: row.sponsorship.escrowContractId,
    })),
  };
}

async function buildCampaignView(db: Database, campaign: Campaign, warning: string | null): Promise<CampaignView> {
  const spotRows = await db.select().from(spots).where(eq(spots.campaignId, campaign.id)).orderBy(asc(spots.sortOrder));
  const spotViews: SpotView[] = [];
  for (const spot of spotRows) {
    const [sponsorship] = await db
      .select()
      .from(sponsorships)
      .where(eq(sponsorships.spotId, spot.id))
      .orderBy(desc(sponsorships.createdAt))
      .limit(1);
    const open = sponsorship && OPEN.includes(sponsorship.status) ? sponsorship : null;
    const txs = open
      ? await db
          .select()
          .from(chainTransactions)
          .where(eq(chainTransactions.sponsorshipId, open.id))
          .orderBy(desc(chainTransactions.createdAt))
      : [];
    spotViews.push({
      id: spot.id,
      name: spot.name,
      covers: spot.covers,
      sponsorGets: spot.sponsorGets,
      releaseCondition: spot.releaseCondition,
      proofType: spot.proofType,
      priceUsdc: formatCampaignUsdc(spot.priceUsdc),
      status: spot.status,
      sortOrder: spot.sortOrder,
      sponsorship: open
        ? {
            id: open.id,
            status: open.status,
            sponsorAddress: open.sponsorAddress,
            sponsorName: open.sponsorName,
            sponsorUrl: open.sponsorUrl,
            sponsorLogoUrl: open.sponsorLogoUrl,
            escrowContractId: open.escrowContractId,
            evidenceUrl: open.evidenceUrl,
            reservedUntil: open.reservedUntil.toISOString(),
            approverAddress: open.approverAddress,
            releaseSignerAddress: open.releaseSignerAddress,
            receiverAddress: open.receiverAddress,
            disputeResolverAddress: open.disputeResolverAddress,
            platformAddress: open.platformAddress,
          }
        : null,
      transactions: txs.map(toTx),
    });
  }

  const activity = await db
    .select({
      operation: chainTransactions.operation,
      hash: chainTransactions.hash,
      status: chainTransactions.status,
      explorerUrl: chainTransactions.explorerUrl,
      amountUsdc: chainTransactions.amountUsdc,
      createdAt: chainTransactions.createdAt,
      spotName: spots.name,
      sponsorAddress: sponsorships.sponsorAddress,
    })
    .from(chainTransactions)
    .innerJoin(sponsorships, eq(sponsorships.id, chainTransactions.sponsorshipId))
    .innerJoin(spots, eq(spots.id, sponsorships.spotId))
    .where(eq(spots.campaignId, campaign.id))
    .orderBy(desc(chainTransactions.createdAt))
    .limit(20);

  return {
    id: campaign.id,
    slug: campaign.slug,
    builderName: campaign.builderName,
    builderAddress: campaign.builderAddress,
    campaignType: normalizeKind(campaign.campaignType, campaign.category).type,
    category: normalizeKind(campaign.campaignType, campaign.category).category,
    title: campaign.title,
    coverUrl: campaign.coverUrl,
    eventName: campaign.eventName ?? campaign.title,
    eventUrl: campaign.eventUrl,
    location: campaign.location,
    purpose: campaign.purpose,
    budgetUsdc: formatCampaignUsdc(campaign.budgetUsdc),
    missingAmountUsdc: formatCampaignUsdc(campaign.missingAmountUsdc),
    deadline: campaign.deadline ? campaign.deadline.toISOString() : null,
    evidenceUrl: campaign.evidenceUrl,
    releaseCondition: campaign.releaseCondition,
    network: campaign.network,
    isExample: campaign.isExample,
    spots: spotViews,
    activity: activity.map((row) => ({
      ...row,
      amountUsdc: row.amountUsdc ? formatUsdc(row.amountUsdc) : null,
      createdAt: row.createdAt.toISOString(),
    })),
    progress: campaignProgress(spotViews),
    warning,
  };
}

export type HomeActivity = {
  operation: string;
  status: string;
  hash: string;
  explorerUrl: string;
  amountUsdc: string | null;
  createdAt: string;
  spotName: string;
  eventName: string | null;
  campaignSlug: string;
  isExample: boolean;
};

export async function listHomeActivity(db: Database, limit = 8): Promise<HomeActivity[]> {
  const rows = await db
    .select({
      operation: chainTransactions.operation,
      status: chainTransactions.status,
      hash: chainTransactions.hash,
      explorerUrl: chainTransactions.explorerUrl,
      amountUsdc: chainTransactions.amountUsdc,
      createdAt: chainTransactions.createdAt,
      spotName: spots.name,
      eventName: campaigns.eventName,
      campaignSlug: campaigns.slug,
      isExample: campaigns.isExample,
    })
    .from(chainTransactions)
    .innerJoin(sponsorships, eq(sponsorships.id, chainTransactions.sponsorshipId))
    .innerJoin(spots, eq(spots.id, sponsorships.spotId))
    .innerJoin(campaigns, eq(campaigns.id, spots.campaignId))
    .where(eq(chainTransactions.status, "verified"))
    .orderBy(desc(chainTransactions.createdAt))
    .limit(limit);
  return rows.map((row) => ({
    ...row,
    amountUsdc: row.amountUsdc ? formatUsdc(row.amountUsdc) : null,
    createdAt: row.createdAt.toISOString(),
  }));
}

function toTx(row: typeof chainTransactions.$inferSelect): TxView {
  return {
    operation: row.operation,
    hash: row.hash,
    status: row.status,
    explorerUrl: row.explorerUrl,
    amountUsdc: row.amountUsdc ? formatUsdc(row.amountUsdc) : null,
    createdAt: row.createdAt.toISOString(),
  };
}
