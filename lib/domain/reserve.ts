import { and, eq, inArray } from "drizzle-orm";
import { campaigns, spots, sponsorships, type Spot, type Sponsorship } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { getAppConfig, getNetworkName } from "@/lib/config";
import { AppError } from "@/lib/errors";
import { engagementId } from "@/lib/ids";
import { assertRecognitionNote } from "@/lib/domain/milestones";
import type { EscrowAction } from "@/lib/trustless/payloads";
import { toStroops } from "@/lib/money";
import { assertPublicKey } from "@/lib/stellar/addresses";
import { buildEscrowRoles } from "@/lib/trustless/roles";

export type ChainProbe = {
  escrowUsdcBalance(contractId: string): Promise<bigint>;
};

const OPEN = ["pending", "funded", "approved", "disbursed"] as const;

export async function reserveSpot(
  db: Database,
  input: {
    spotId: string;
    sponsorAddress: string;
    sponsorName?: string | null;
    sponsorUrl?: string | null;
    sponsorLogoUrl?: string | null;
    recognitionNote?: string | null;
    now?: Date;
  },
  probe: ChainProbe,
): Promise<{ spot: Spot; sponsorship: Sponsorship }> {
  const recognitionNote = assertRecognitionNote(input.recognitionNote);
  const sponsor = assertPublicKey(input.sponsorAddress, "Sponsor address");
  const now = input.now ?? new Date();
  const config = getAppConfig();
  const { platformAddress, disputeResolverAddress } = requirePlatform(config);

  return db.transaction(async (tx) => {
    const executor = tx as unknown as Database;
    const spot = await lockSpot(executor, input.spotId);
    const reconciled = await reconcileLocked(executor, spot, probe, now);
    if (reconciled.status !== "available") {
      throw new AppError("SPOT_UNAVAILABLE", "This spot is no longer available.", 409);
    }

    const [campaign] = await executor.select().from(campaigns).where(eq(campaigns.id, spot.campaignId)).limit(1);
    if (!campaign) throw new AppError("NOT_FOUND", "That campaign does not exist.", 404);
    if (campaign.status === "cancelled") {
      throw new AppError("CAMPAIGN_CANCELLED", "This campaign was cancelled, so it cannot be sponsored.", 409);
    }
    if (campaign.network !== getNetworkName()) {
      throw new AppError(
        "WRONG_NETWORK",
        `This campaign is on ${campaign.network}. This server is running on ${getNetworkName()}.`,
        409,
      );
    }
    if (campaign.deadline && campaign.deadline.getTime() <= now.getTime()) {
      throw new AppError("DEADLINE_PASSED", "The campaign deadline has passed, so this spot cannot be reserved.", 409);
    }
    if (sponsor === campaign.builderAddress) {
      throw new AppError("SAME_PARTY", "The builder cannot sponsor their own spot.", 400);
    }

    const [claimed] = await executor
      .update(spots)
      .set({ status: "pending", updatedAt: now })
      .where(and(eq(spots.id, spot.id), eq(spots.status, "available")))
      .returning();
    if (!claimed) throw new AppError("SPOT_UNAVAILABLE", "This spot is no longer available.", 409);

    const roles = buildEscrowRoles({
      sponsor,
      builder: campaign.builderAddress,
      platformAddress,
      disputeResolverAddress,
    });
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
        status: "pending",
        reservedUntil: new Date(now.getTime() + config.reservationTtlSeconds * 1000),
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
    if (!sponsorship) throw new AppError("INTERNAL", "The reservation was not saved.", 500);
    return { spot: claimed, sponsorship };
  });
}

export async function cancelSignature(
  db: Database,
  input: { sponsorshipId: string; signer: string; step: EscrowAction },
): Promise<{ sponsorshipStatus: string; spotStatus: string; releasedReservation: boolean }> {
  const signer = assertPublicKey(input.signer, "Signer");
  const now = new Date();
  return db.transaction(async (tx) => {
    const executor = tx as unknown as Database;
    const [preview] = await executor.select().from(sponsorships).where(eq(sponsorships.id, input.sponsorshipId)).limit(1);
    if (!preview) throw new AppError("NOT_FOUND", "That sponsorship does not exist.", 404);
    const spot = await lockSpot(executor, preview.spotId);
    const [sponsorship] = await executor
      .select()
      .from(sponsorships)
      .where(eq(sponsorships.id, input.sponsorshipId))
      .for("update")
      .limit(1);
    if (!sponsorship) throw new AppError("NOT_FOUND", "That sponsorship does not exist.", 404);

    const allowed = new Set([
      sponsorship.sponsorAddress,
      sponsorship.approverAddress,
      sponsorship.releaseSignerAddress,
      sponsorship.serviceProviderAddress,
    ]);
    if (!allowed.has(signer)) {
      throw new AppError("WRONG_ROLE", "Only the sponsor or the builder on this spot can cancel a signature.", 403);
    }

    if (sponsorship.status !== "pending") {
      return {
        sponsorshipStatus: sponsorship.status,
        spotStatus: spot.status,
        releasedReservation: false,
      };
    }

    const hasDeploy = Boolean(sponsorship.escrowContractId);
    if (input.step !== "deploy" || hasDeploy) {
      await executor
        .update(sponsorships)
        .set({
          preparedAction: null,
          preparedHash: null,
          preparedEvidenceUrl: null,
          preparedEvidenceNote: null,
          preparedDisputeReason: null,
          updatedAt: now,
        })
        .where(eq(sponsorships.id, sponsorship.id));
      return {
        sponsorshipStatus: "pending",
        spotStatus: "pending",
        releasedReservation: false,
      };
    }

    if (sponsorship.escrowMode === "multi") {
      // A whole-campaign reservation is released as one: every milestone goes back to the market together.
      const group = await executor
        .select({ sponsorshipId: sponsorships.id, spotId: spots.id })
        .from(sponsorships)
        .innerJoin(spots, eq(spots.id, sponsorships.spotId))
        .where(
          and(
            eq(spots.campaignId, spot.campaignId),
            eq(sponsorships.escrowMode, "multi"),
            eq(sponsorships.sponsorAddress, sponsorship.sponsorAddress),
            eq(sponsorships.status, "pending"),
          ),
        );
      const ids = group.map((row) => row.sponsorshipId);
      const spotIds = group.map((row) => row.spotId);
      if (ids.length) {
        await executor
          .update(sponsorships)
          .set({ status: "cancelled", preparedAction: null, preparedHash: null, updatedAt: now })
          .where(inArray(sponsorships.id, ids));
        await executor
          .update(spots)
          .set({ status: "available", milestoneIndex: null, updatedAt: now })
          .where(inArray(spots.id, spotIds));
      }
      return { sponsorshipStatus: "cancelled", spotStatus: "available", releasedReservation: true };
    }
    await executor
      .update(sponsorships)
      .set({ status: "cancelled", preparedAction: null, preparedHash: null, preparedEvidenceUrl: null, updatedAt: now })
      .where(eq(sponsorships.id, sponsorship.id));
    await executor.update(spots).set({ status: "available", updatedAt: now }).where(eq(spots.id, spot.id));
    return { sponsorshipStatus: "cancelled", spotStatus: "available", releasedReservation: true };
  });
}

export async function reconcileSpot(db: Database, spotId: string, probe: ChainProbe, now = new Date()): Promise<Spot> {
  return db.transaction(async (tx) => {
    const executor = tx as unknown as Database;
    const spot = await lockSpot(executor, spotId);
    return reconcileLocked(executor, spot, probe, now);
  });
}

async function lockSpot(tx: Database, spotId: string): Promise<Spot> {
  const [spot] = await tx.select().from(spots).where(eq(spots.id, spotId)).for("update").limit(1);
  if (!spot) throw new AppError("NOT_FOUND", "That spot does not exist.", 404);
  return spot;
}

async function reconcileLocked(tx: Database, spot: Spot, probe: ChainProbe, now: Date): Promise<Spot> {
  if (spot.status !== "pending") return spot;
  const [sponsorship] = await tx
    .select()
    .from(sponsorships)
    .where(and(eq(sponsorships.spotId, spot.id), inArray(sponsorships.status, [...OPEN])))
    .for("update")
    .limit(1);
  if (!sponsorship) {
    const [updated] = await tx.update(spots).set({ status: "available", updatedAt: now }).where(eq(spots.id, spot.id)).returning();
    return updated ?? spot;
  }
  if (sponsorship.reservedUntil.getTime() > now.getTime()) return spot;

  if (sponsorship.escrowContractId) {
    const balance = await probe.escrowUsdcBalance(sponsorship.escrowContractId);
    if (balance >= toStroops(spot.priceUsdc)) {
      await tx.update(sponsorships).set({ status: "funded", updatedAt: now }).where(eq(sponsorships.id, sponsorship.id));
      const [updated] = await tx.update(spots).set({ status: "funded", updatedAt: now }).where(eq(spots.id, spot.id)).returning();
      return updated ?? { ...spot, status: "funded" };
    }
  }

  await tx.update(sponsorships).set({ status: "expired", updatedAt: now }).where(eq(sponsorships.id, sponsorship.id));
  const [updated] = await tx.update(spots).set({ status: "available", updatedAt: now }).where(eq(spots.id, spot.id)).returning();
  return updated ?? { ...spot, status: "available" };
}

function requirePlatform(config: ReturnType<typeof getAppConfig>): { platformAddress: string; disputeResolverAddress: string } {
  if (!config.platformAddress || !config.disputeResolverAddress) {
    throw new AppError(
      "PLATFORM_ADDRESS_MISSING",
      "Set PLATFORM_ADDRESS to a Stellar public key before a sponsor can reserve a spot. Keep the secret offline.",
      500,
    );
  }
  return { platformAddress: config.platformAddress, disputeResolverAddress: config.disputeResolverAddress };
}
