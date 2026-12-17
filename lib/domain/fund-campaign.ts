import { asc, eq } from "drizzle-orm";
import { campaigns, spots, sponsorships, type Sponsorship, type Spot } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { getAppConfig, getNetworkName } from "@/lib/config";
import { AppError } from "@/lib/errors";
import { engagementId } from "@/lib/ids";
import { assertPublicKey } from "@/lib/stellar/addresses";
import { buildEscrowRoles } from "@/lib/trustless/roles";
import { canFundWholeCampaign, assertRecognitionNote, totalOfSpots } from "@/lib/domain/milestones";
import { reconcileSpot, type ChainProbe } from "@/lib/domain/reserve";

/**
 * Reserve every milestone of a campaign for one sponsor, so a single multi-release escrow can hold them all.
 * It works only while no milestone has been sponsored. The first milestone is the anchor that signs deploy and fund.
 */
export async function reserveCampaign(
  db: Database,
  input: {
    slug: string;
    sponsorAddress: string;
    sponsorName?: string | null;
    sponsorUrl?: string | null;
    sponsorLogoUrl?: string | null;
    recognitionNote?: string | null;
    now?: Date;
  },
  probe: ChainProbe,
): Promise<{ anchor: Sponsorship; sponsorships: Sponsorship[]; spots: Spot[]; totalUsdc: string }> {
  const sponsor = assertPublicKey(input.sponsorAddress, "Sponsor address");
  const recognitionNote = assertRecognitionNote(input.recognitionNote);
  const now = input.now ?? new Date();
  const config = getAppConfig();
  if (!config.platformAddress || !config.disputeResolverAddress) {
    throw new AppError(
      "PLATFORM_ADDRESS_MISSING",
      "Set PLATFORM_ADDRESS to a Stellar public key before a sponsor can fund a campaign. Keep the secret offline.",
      500,
    );
  }
  const { platformAddress, disputeResolverAddress } = config;

  const [preview] = await db.select().from(campaigns).where(eq(campaigns.slug, input.slug)).limit(1);
  if (!preview) throw new AppError("NOT_FOUND", "That campaign does not exist.", 404);
  // Expired reservations free their spots first, so a lapsed attempt does not block a new one.
  for (const spot of await db.select().from(spots).where(eq(spots.campaignId, preview.id))) {
    if (spot.status === "pending") await reconcileSpot(db, spot.id, probe, now);
  }

  return db.transaction(async (tx) => {
    const executor = tx as unknown as Database;
    const [campaign] = await executor.select().from(campaigns).where(eq(campaigns.id, preview.id)).for("update").limit(1);
    if (!campaign) throw new AppError("NOT_FOUND", "That campaign does not exist.", 404);
    const rows = await executor
      .select()
      .from(spots)
      .where(eq(spots.campaignId, campaign.id))
      .orderBy(asc(spots.sortOrder), asc(spots.id))
      .for("update");

    if (campaign.status === "cancelled") {
      throw new AppError("CAMPAIGN_CANCELLED", "This campaign was cancelled, so it cannot be sponsored.", 409);
    }
    if (!canFundWholeCampaign(rows.map((spot) => spot.status))) {
      throw new AppError(
        "CAMPAIGN_NOT_OPEN",
        "The whole campaign can be funded only while no milestone has been sponsored. Sponsor a single milestone instead.",
        409,
      );
    }
    if (campaign.network !== getNetworkName()) {
      throw new AppError(
        "WRONG_NETWORK",
        `This campaign is on ${campaign.network}. This server is running on ${getNetworkName()}.`,
        409,
      );
    }
    if (campaign.deadline && campaign.deadline.getTime() <= now.getTime()) {
      throw new AppError("DEADLINE_PASSED", "The campaign deadline has passed, so it cannot be funded.", 409);
    }
    if (sponsor === campaign.builderAddress) {
      throw new AppError("SAME_PARTY", "The builder cannot sponsor their own campaign.", 400);
    }

    const roles = buildEscrowRoles({ sponsor, builder: campaign.builderAddress, platformAddress, disputeResolverAddress });
    const reservedUntil = new Date(now.getTime() + config.reservationTtlSeconds * 1000);
    const created: Sponsorship[] = [];
    const claimed: Spot[] = [];
    for (const [index, spot] of rows.entries()) {
      const [updatedSpot] = await executor
        .update(spots)
        .set({ status: "pending", milestoneIndex: index, updatedAt: now })
        .where(eq(spots.id, spot.id))
        .returning();
      const [sponsorship] = await executor
        .insert(sponsorships)
        .values({
          spotId: spot.id,
          sponsorAddress: sponsor,
          sponsorName: input.sponsorName?.trim() || null,
          sponsorUrl: input.sponsorUrl?.trim() || null,
          sponsorLogoUrl: input.sponsorLogoUrl?.trim() || null,
          recognitionNote,
          engagementId: engagementId(),
          escrowMode: "multi",
          milestoneIndex: index,
          status: "pending",
          reservedUntil,
          approverAddress: roles.approver,
          releaseSignerAddress: roles.releaseSigner,
          serviceProviderAddress: roles.serviceProvider,
          receiverAddress: roles.receiver,
          platformAddress: roles.platformAddress,
          disputeResolverAddress: roles.disputeResolver,
          network: campaign.network,
          updatedAt: now,
        })
        .returning();
      if (!updatedSpot || !sponsorship) throw new AppError("INTERNAL", "The reservation was not saved.", 500);
      claimed.push(updatedSpot);
      created.push(sponsorship);
    }
    await executor.update(campaigns).set({ escrowMode: "multi", escrowContractId: null }).where(eq(campaigns.id, campaign.id));
    const anchor = created[0];
    if (!anchor) throw new AppError("INTERNAL", "The reservation was not saved.", 500);
    return { anchor, sponsorships: created, spots: claimed, totalUsdc: totalOfSpots(rows) };
  });
}
