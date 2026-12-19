import { isSurface, parseSurfaceLayout, type Cell, type SponsorSurface } from "@/lib/sponsor-surface";
import { parseVideoUrl, safeAttachments, safeGallery } from "@/lib/campaign-media";
import { getNetwork } from "@/lib/config";
import { campaignLock } from "@/lib/domain/campaign-edit";
import { getProfiles } from "@/lib/domain/profiles";
import { and, asc, desc, eq, inArray, isNotNull, or } from "drizzle-orm";
import { campaigns, chainTransactions, spots, sponsorships, type Campaign } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { campaignProgress, type Progress } from "@/lib/domain/progress";
import { reconcileSpot, type ChainProbe } from "@/lib/domain/reserve";
import { formatCampaignUsdc, formatCents, formatUsdc, sumCents } from "@/lib/money";
import { normalizeKind, parseProofTypes, type CampaignType, type Category, type ProofType } from "@/lib/categories";
import { socialLinks, type SocialLink } from "@/lib/profile-links";
import {
  buildSponsorWall,
  canFundWholeCampaign,
  milestoneStatus,
  totalOfSpots,
  type MilestoneStatus,
  type WallEntry,
} from "@/lib/domain/milestones";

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
  evidenceNote: string | null;
  evidenceSubmittedAt: string | null;
  disputedAt: string | null;
  disputeReason: string | null;
  recognitionNote: string | null;
  escrowMode: "single" | "multi";
  milestoneIndex: number | null;
  reservedUntil: string;
  approverAddress: string;
  releaseSignerAddress: string;
  receiverAddress: string;
  disputeResolverAddress: string;
  platformAddress: string;
};

/** A sponsorship of this spot that was settled by a dispute resolution, kept as history even after the spot reopened. */
export type PastResolution = {
  resolution: "refund" | "release";
  resolvedAt: string;
  disputeReason: string | null;
  txUrl: string | null;
};

export type SpotView = {
  id: string;
  name: string;
  covers: string;
  sponsorGets: string;
  releaseCondition: string | null;
  proofType: string | null;
  /** The same value as `proofType`, as a list: one or more of link, photo, document. */
  proofTypes: ProofType[];
  priceUsdc: string;
  status: string;
  milestone: MilestoneStatus;
  sortOrder: number;
  sponsorship: SponsorshipView | null;
  transactions: TxView[];
  pastResolutions: PastResolution[];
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
  videoUrl: string | null;
  galleryImages: string[];
  attachments: { label: string; url: string }[];
  sponsorSurface: SponsorSurface | null;
  surfaceLayout: Cell[] | null;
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
  /** True while no milestone is taken and there are at least two, so one sponsor can fund them all. */
  canFundAll: boolean;
  totalUsdc: string;
  /** Set while a whole-campaign escrow is being funded or already holds the milestones. */
  fullFunding: { anchorSponsorshipId: string; sponsorAddress: string; status: string; escrowContractId: string | null } | null;
  wall: WallEntry[];
  activity: ActivityView[];
  progress: Progress;
  warning: string | null;
  status: "active" | "cancelled";
  /** Same lock rule the edit and cancel endpoints use, so the UI can explain why a button is off. */
  locked: boolean;
  builderHasProfile: boolean;
  /** The creator as a person: name, photo, story and public links. Null when they have no profile yet. */
  builder: { displayName: string; avatarUrl: string | null; bio: string | null; links: SocialLink[] } | null;
  /** Names and photos of every wallet on this campaign that has a profile, so screens show people and not G... keys. */
  people: Record<string, { displayName: string; avatarUrl: string | null }>;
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
  const rows = await db.select().from(campaigns).where(and(eq(campaigns.status, "active"), eq(campaigns.network, getNetwork().name)))
    .orderBy(desc(campaigns.createdAt));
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
  // Disputes this wallet can decide: it is the resolver and the funds are still in escrow.
  const toResolve = await db
    .select({ sponsorship: sponsorships, spot: spots, campaign: campaigns })
    .from(sponsorships)
    .innerJoin(spots, eq(spots.id, sponsorships.spotId))
    .innerJoin(campaigns, eq(campaigns.id, spots.campaignId))
    .where(
      and(
        eq(sponsorships.disputeResolverAddress, address),
        isNotNull(sponsorships.disputedAt),
        inArray(sponsorships.status, ["funded", "approved"]),
      ),
    )
    .orderBy(desc(sponsorships.disputedAt));
  const involved = await db
    .select({ sponsorship: sponsorships, spot: spots, campaign: campaigns })
    .from(sponsorships)
    .innerJoin(spots, eq(spots.id, sponsorships.spotId))
    .innerJoin(campaigns, eq(campaigns.id, spots.campaignId))
    .where(
      and(
        isNotNull(sponsorships.disputedAt),
        or(eq(sponsorships.sponsorAddress, address), eq(campaigns.builderAddress, address), eq(sponsorships.receiverAddress, address)),
      ),
    )
    .orderBy(desc(sponsorships.disputedAt));
  const disputeTxs = involved.length
    ? await db
        .select()
        .from(chainTransactions)
        .where(
          and(
            inArray(chainTransactions.sponsorshipId, involved.map((row) => row.sponsorship.id)),
            inArray(chainTransactions.operation, ["dispute", "resolve"]),
            eq(chainTransactions.status, "verified"),
          ),
        )
    : [];
  const totalSponsored = formatCents(
    sumCents(sponsored.filter((row) => ["funded", "approved", "disbursed"].includes(row.sponsorship.status)).map((row) => row.spot.priceUsdc)),
  );
  return {
    totalSponsoredUsdc: formatCampaignUsdc(totalSponsored),
    disputes: involved.map((row) => {
      const resolved = row.sponsorship.resolution === "refund" || row.sponsorship.resolution === "release" ? row.sponsorship.resolution : null;
      const tx =
        disputeTxs.find((item) => item.sponsorshipId === row.sponsorship.id && item.operation === (resolved ? "resolve" : "dispute")) ??
        disputeTxs.find((item) => item.sponsorshipId === row.sponsorship.id);
      return {
        id: row.sponsorship.id,
        campaignSlug: row.campaign.slug,
        spotId: row.spot.id,
        eventName: row.campaign.title,
        spotName: row.spot.name,
        priceUsdc: formatCampaignUsdc(row.spot.priceUsdc),
        disputeReason: row.sponsorship.disputeReason,
        status: resolved === "refund" ? ("refunded" as const) : resolved === "release" ? ("released" as const) : ("open" as const),
        role: row.sponsorship.sponsorAddress === address ? ("sponsor" as const) : ("creator" as const),
        txUrl: tx?.explorerUrl ?? null,
        disputedAt: row.sponsorship.disputedAt ? row.sponsorship.disputedAt.toISOString() : null,
      };
    }),
    resolving: toResolve.map((row) => ({
      id: row.sponsorship.id,
      spotName: row.spot.name,
      priceUsdc: formatCampaignUsdc(row.spot.priceUsdc),
      campaignSlug: row.campaign.slug,
      spotId: row.spot.id,
      eventName: row.campaign.title,
      disputeReason: row.sponsorship.disputeReason,
    })),
    campaigns: await Promise.all(
      built.map(async (campaign) => {
        const rows = await db.select().from(spots).where(eq(spots.campaignId, campaign.id)).orderBy(asc(spots.sortOrder));
        const progress = campaignProgress(rows);
        return {
          slug: campaign.slug,
          eventName: campaign.title,
          status: campaign.status === "cancelled" ? ("cancelled" as const) : ("active" as const),
          locked: (await campaignLock(db, campaign.id)).locked,
          isExample: campaign.isExample,
          network: campaign.network,
          category: campaign.category,
          raised: progress.raised,
          total: progress.total,
          percent: progress.percent,
          spots: await Promise.all(
            rows.map(async (spot) => {
              const open = await openSponsorshipOf(db, spot.id);
              return {
                id: spot.id,
                name: spot.name,
                status: spot.status,
                milestone: milestoneStatus(spot.status, open),
                priceUsdc: formatCampaignUsdc(spot.priceUsdc),
              };
            }),
          ),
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
      escrowMode: row.sponsorship.escrowMode === "multi" ? "multi" : "single",
      milestone: milestoneStatus(row.spot.status, row.sponsorship),
    })),
  };
}

async function openSponsorshipOf(db: Database, spotId: string): Promise<OpenSponsorship | null> {
  const [sponsorship] = await db
    .select()
    .from(sponsorships)
    .where(eq(sponsorships.spotId, spotId))
    .orderBy(desc(sponsorships.createdAt))
    .limit(1);
  return sponsorship && OPEN.includes(sponsorship.status) ? sponsorship : null;
}

async function buildCampaignView(db: Database, campaign: Campaign, warning: string | null): Promise<CampaignView> {
  const spotRows = await db.select().from(spots).where(eq(spots.campaignId, campaign.id)).orderBy(asc(spots.sortOrder));
  const spotViews: SpotView[] = [];
  const opens = new Map<string, OpenSponsorship | null>();
  for (const spot of spotRows) {
    const [sponsorship] = await db
      .select()
      .from(sponsorships)
      .where(eq(sponsorships.spotId, spot.id))
      .orderBy(desc(sponsorships.createdAt))
      .limit(1);
    opens.set(spot.id, sponsorship && OPEN.includes(sponsorship.status) ? sponsorship : null);
  }
  const resolvedRows = spotRows.length
    ? await db
        .select()
        .from(sponsorships)
        .where(and(inArray(sponsorships.spotId, spotRows.map((spot) => spot.id)), isNotNull(sponsorships.resolvedAt)))
        .orderBy(desc(sponsorships.resolvedAt))
    : [];
  const resolveTxs = resolvedRows.length
    ? await db
        .select()
        .from(chainTransactions)
        .where(and(inArray(chainTransactions.sponsorshipId, resolvedRows.map((row) => row.id)), eq(chainTransactions.operation, "resolve")))
    : [];
  const anchors = new Map<string, string>();
  for (const open of opens.values()) {
    if (open && open.escrowMode === "multi" && open.milestoneIndex === 0) anchors.set(open.sponsorAddress, open.id);
  }
  for (const spot of spotRows) {
    const open = opens.get(spot.id) ?? null;
    // A whole-campaign escrow is deployed and funded once, from its first milestone: those receipts belong to every milestone.
    const own = open
      ? await db
          .select()
          .from(chainTransactions)
          .where(eq(chainTransactions.sponsorshipId, open.id))
          .orderBy(desc(chainTransactions.createdAt))
      : [];
    const shared =
      open && open.escrowMode === "multi" && open.milestoneIndex !== 0 && anchors.get(open.sponsorAddress)
        ? await db
            .select()
            .from(chainTransactions)
            .where(
              and(
                eq(chainTransactions.sponsorshipId, anchors.get(open.sponsorAddress) as string),
                inArray(chainTransactions.operation, ["deploy", "fund"]),
              ),
            )
        : [];
    const txs = [...own, ...shared].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    spotViews.push({
      id: spot.id,
      name: spot.name,
      covers: spot.covers,
      sponsorGets: spot.sponsorGets,
      releaseCondition: spot.releaseCondition,
      proofType: spot.proofType,
      proofTypes: parseProofTypes(spot.proofType),
      priceUsdc: formatCampaignUsdc(spot.priceUsdc),
      status: spot.status,
      milestone: milestoneStatus(spot.status, open),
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
            evidenceNote: open.evidenceNote,
            evidenceSubmittedAt: open.evidenceSubmittedAt ? open.evidenceSubmittedAt.toISOString() : null,
            disputedAt: open.disputedAt ? open.disputedAt.toISOString() : null,
            disputeReason: open.disputeReason,
            recognitionNote: open.recognitionNote,
            escrowMode: open.escrowMode === "multi" ? "multi" : "single",
            milestoneIndex: open.milestoneIndex,
            reservedUntil: open.reservedUntil.toISOString(),
            approverAddress: open.approverAddress,
            releaseSignerAddress: open.releaseSignerAddress,
            receiverAddress: open.receiverAddress,
            disputeResolverAddress: open.disputeResolverAddress,
            platformAddress: open.platformAddress,
          }
        : null,
      transactions: txs.map(toTx),
      pastResolutions: resolvedRows
        .filter((row) => row.spotId === spot.id && row.resolvedAt && (row.resolution === "refund" || row.resolution === "release"))
        .map((row) => ({
          resolution: row.resolution as "refund" | "release",
          resolvedAt: (row.resolvedAt as Date).toISOString(),
          disputeReason: row.disputeReason,
          txUrl: resolveTxs.find((tx) => tx.sponsorshipId === row.id)?.explorerUrl ?? null,
        })),
    });
  }

  const profileMap = await getProfiles(db, [
    campaign.builderAddress,
    ...spotViews.flatMap((spot) =>
      spot.sponsorship
        ? [
            spot.sponsorship.sponsorAddress,
            spot.sponsorship.approverAddress,
            spot.sponsorship.releaseSignerAddress,
            spot.sponsorship.receiverAddress,
            spot.sponsorship.disputeResolverAddress,
          ]
        : [],
    ),
  ]);
  const profileSet = new Set(profileMap.keys());
  // A sponsor who did not upload a logo for this spot still shows the avatar of their profile, on the sticker and the wall.
  for (const spot of spotViews) {
    if (spot.sponsorship && !spot.sponsorship.sponsorLogoUrl) {
      spot.sponsorship.sponsorLogoUrl = profileMap.get(spot.sponsorship.sponsorAddress)?.avatarUrl ?? null;
    }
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
    videoUrl: parseVideoUrl(campaign.videoUrl)?.url ?? null,
    galleryImages: safeGallery(campaign.galleryImages),
    attachments: safeAttachments(campaign.attachments),
    sponsorSurface: isSurface(campaign.sponsorSurface) ? campaign.sponsorSurface : null,
    surfaceLayout: parseSurfaceLayout(campaign.surfaceLayout, spotViews.length),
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
    canFundAll: canFundWholeCampaign(spotViews.map((spot) => spot.status)),
    totalUsdc: totalOfSpots(spotViews),
    fullFunding: fullFundingOf(spotViews),
    wall: buildSponsorWall(spotViews).map((entry) => ({ ...entry, hasProfile: profileSet.has(entry.address) })),
    activity: activity.map((row) => ({
      ...row,
      amountUsdc: row.amountUsdc ? formatUsdc(row.amountUsdc) : null,
      createdAt: row.createdAt.toISOString(),
    })),
    progress: campaignProgress(spotViews),
    warning,
    status: campaign.status === "cancelled" ? "cancelled" : "active",
    locked: (await campaignLock(db, campaign.id)).locked,
    builderHasProfile: profileSet.has(campaign.builderAddress),
    builder: (() => {
      const profile = profileMap.get(campaign.builderAddress);
      return profile ? { displayName: profile.displayName, avatarUrl: profile.avatarUrl, bio: profile.bio, links: socialLinks(profile) } : null;
    })(),
    people: Object.fromEntries([...profileMap].map(([address, profile]) => [address, { displayName: profile.displayName, avatarUrl: profile.avatarUrl }])),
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
    .where(and(eq(chainTransactions.status, "verified"), eq(campaigns.network, getNetwork().name)))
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

type OpenSponsorship = typeof sponsorships.$inferSelect;

/** The milestone-0 sponsorship of a whole-campaign escrow: the one that holds the deploy and fund receipts. */
function fullFundingOf(spotViews: SpotView[]): CampaignView["fullFunding"] {
  const anchor = spotViews.find((spot) => spot.sponsorship?.escrowMode === "multi" && spot.sponsorship.milestoneIndex === 0);
  const sponsorship = anchor?.sponsorship;
  if (!anchor || !sponsorship) return null;
  return {
    anchorSponsorshipId: sponsorship.id,
    sponsorAddress: sponsorship.sponsorAddress,
    status: anchor.status,
    escrowContractId: sponsorship.escrowContractId,
  };
}
