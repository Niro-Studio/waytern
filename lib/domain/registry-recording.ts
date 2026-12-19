import { eq } from "drizzle-orm";
import { getAppConfig, getRegistryContractId } from "@/lib/config";
import type { Database } from "@/lib/db/client";
import { campaigns, sponsorships, spots } from "@/lib/db/schema";
import { recordInRegistry, type RegistryRecord } from "@/lib/stellar/record-registry";

/** Builds the registry record for a settled sponsorship, or null when it is not a release or a resolved dispute. */
export async function loadRegistryRecord(db: Database, sponsorshipId: string): Promise<RegistryRecord | null> {
  const [row] = await db
    .select({ sponsorship: sponsorships, spot: spots, campaign: campaigns })
    .from(sponsorships)
    .innerJoin(spots, eq(sponsorships.spotId, spots.id))
    .innerJoin(campaigns, eq(spots.campaignId, campaigns.id))
    .where(eq(sponsorships.id, sponsorshipId))
    .limit(1);
  if (!row) return null;
  const { sponsorship, spot, campaign } = row;
  const escrowContract = sponsorship.escrowContractId;
  if (!escrowContract) return null;
  const disputed = sponsorship.resolution !== null;
  if (!disputed && sponsorship.status !== "disbursed") return null;
  return {
    kind: disputed ? "dispute" : "receipt",
    campaignSlug: campaign.slug,
    spotId: spot.id,
    creator: sponsorship.receiverAddress,
    sponsor: sponsorship.sponsorAddress,
    escrowContract,
    milestoneIndex: sponsorship.milestoneIndex ?? Number(getAppConfig().milestoneIndex),
    amountUsdc: spot.priceUsdc,
    evidence: sponsorship.evidenceUrl ?? sponsorship.evidenceNote ?? sponsorship.disputeReason ?? "no evidence submitted",
    refundedToSponsor: sponsorship.resolution === "refund",
  };
}

/** Fire and forget. Does nothing unless the registry and a recorder key are configured, and never throws. */
export async function recordSettlement(db: Database, sponsorshipId: string): Promise<void> {
  try {
    if (!getRegistryContractId() || !process.env.WAYTERN_REGISTRY_RECORDER_SECRET?.trim()) return;
    const record = await loadRegistryRecord(db, sponsorshipId);
    if (record) await recordInRegistry(record);
  } catch {
    // Recording is best effort and must never affect the release or the dispute.
  }
}
