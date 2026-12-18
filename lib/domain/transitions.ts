import { and, eq, inArray } from "drizzle-orm";
import { campaigns, chainTransactions, spots, sponsorships, type Sponsorship, type Spot } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { AppError } from "@/lib/errors";
import { assertActionAllowed } from "@/lib/domain/guards";
import type { EscrowAction } from "@/lib/trustless/payloads";

export type TransitionResult = {
  idempotent: boolean;
  sponsorship: Sponsorship;
  spot: Spot;
};

async function lockPair(tx: Database, sponsorshipId: string): Promise<{ sponsorship: Sponsorship; spot: Spot }> {
  const [preview] = await tx.select().from(sponsorships).where(eq(sponsorships.id, sponsorshipId)).limit(1);
  if (!preview) throw new AppError("NOT_FOUND", "That sponsorship does not exist.", 404);
  const [spot] = await tx.select().from(spots).where(eq(spots.id, preview.spotId)).for("update").limit(1);
  if (!spot) throw new AppError("NOT_FOUND", "That spot does not exist.", 404);
  const [sponsorship] = await tx.select().from(sponsorships).where(eq(sponsorships.id, sponsorshipId)).for("update").limit(1);
  if (!sponsorship) throw new AppError("NOT_FOUND", "That sponsorship does not exist.", 404);
  return { sponsorship, spot };
}

const ACTIVE_STATUSES = ["pending", "funded", "approved", "disbursed"];

/** Every other milestone of the same whole-campaign escrow, with its spot locked. Empty for a single-release sponsorship. */
async function lockSiblings(tx: Database, sponsorship: Sponsorship, spot: Spot): Promise<Array<{ sponsorship: Sponsorship; spot: Spot }>> {
  if (sponsorship.escrowMode !== "multi") return [];
  await tx.select({ id: spots.id }).from(spots).where(eq(spots.campaignId, spot.campaignId)).orderBy(spots.id).for("update");
  const rows = await tx
    .select({ sponsorship: sponsorships, spot: spots })
    .from(sponsorships)
    .innerJoin(spots, eq(spots.id, sponsorships.spotId))
    .where(
      and(
        eq(spots.campaignId, spot.campaignId),
        eq(sponsorships.escrowMode, "multi"),
        eq(sponsorships.sponsorAddress, sponsorship.sponsorAddress),
        inArray(sponsorships.status, ACTIVE_STATUSES),
      ),
    );
  return rows.filter((row) => row.sponsorship.id !== sponsorship.id);
}

export async function applyVerifiedTransition(
  db: Database,
  input: {
    sponsorshipId: string;
    action: EscrowAction;
    hash: string;
    sourceAccount: string;
    explorerUrl: string;
    contractId?: string | null;
    amountUsdc?: string | null;
    assetCode?: string | null;
    assetIssuer?: string | null;
    evidenceUrl?: string | null;
    resolution?: "refund" | "release" | null;
    reservationTtlSeconds: number;
    now?: Date;
  },
): Promise<TransitionResult> {
  const now = input.now ?? new Date();
  return db.transaction(async (tx) => {
    const locked = await lockPair(tx as unknown as Database, input.sponsorshipId);
    const [existing] = await tx.select().from(chainTransactions).where(eq(chainTransactions.hash, input.hash)).limit(1);
    if (existing) {
      if (
        existing.status === "verified" &&
        existing.operation === input.action &&
        existing.sponsorshipId === input.sponsorshipId
      ) {
        return { idempotent: true, sponsorship: locked.sponsorship, spot: locked.spot };
      }
      throw new AppError("HASH_CONFLICT", "This transaction hash was already recorded for a different operation.", 409);
    }

    assertActionAllowed(input.action, locked.sponsorship, input.sourceAccount);
    if (input.action === "deploy" && !input.contractId) {
      throw new AppError(
        "CONTRACT_ID_MISSING",
        "The deploy transaction succeeded, but Waytern could not read the new escrow contract id. The spot was left pending.",
        502,
      );
    }

    await tx.insert(chainTransactions).values({
      sponsorshipId: input.sponsorshipId,
      operation: input.action,
      hash: input.hash,
      status: "verified",
      amountUsdc: input.amountUsdc ?? null,
      assetCode: input.assetCode ?? null,
      assetIssuer: input.assetIssuer ?? null,
      contractId: input.contractId ?? locked.sponsorship.escrowContractId,
      sourceAccount: input.sourceAccount,
      explorerUrl: input.explorerUrl,
    });

    const sponsorshipPatch: Partial<typeof sponsorships.$inferInsert> = {
      preparedAction: null,
      preparedHash: null,
      preparedEvidenceUrl: null,
      preparedEvidenceNote: null,
      preparedDisputeReason: null,
      preparedResolution: null,
      updatedAt: now,
    };
    const spotPatch: Partial<typeof spots.$inferInsert> = { updatedAt: now };
    const siblings = input.action === "deploy" || input.action === "fund"
      ? await lockSiblings(tx as unknown as Database, locked.sponsorship, locked.spot)
      : [];

    switch (input.action) {
      case "deploy": {
        sponsorshipPatch.escrowContractId = input.contractId;
        const reservedUntil = new Date(now.getTime() + input.reservationTtlSeconds * 1000);
        sponsorshipPatch.reservedUntil = reservedUntil;
        if (locked.sponsorship.escrowMode === "multi") {
          if (siblings.length) {
            await tx
              .update(sponsorships)
              .set({ escrowContractId: input.contractId, reservedUntil, preparedAction: null, preparedHash: null, updatedAt: now })
              .where(inArray(sponsorships.id, siblings.map((row) => row.sponsorship.id)));
          }
          await tx
            .update(campaigns)
            .set({ escrowMode: "multi", escrowContractId: input.contractId ?? null })
            .where(eq(campaigns.id, locked.spot.campaignId));
        }
        break;
      }
      case "fund":
        sponsorshipPatch.status = "funded";
        spotPatch.status = "funded";
        if (siblings.length) {
          await tx
            .update(sponsorships)
            .set({ status: "funded", preparedAction: null, preparedHash: null, updatedAt: now })
            .where(inArray(sponsorships.id, siblings.map((row) => row.sponsorship.id)));
          await tx
            .update(spots)
            .set({ status: "funded", updatedAt: now })
            .where(inArray(spots.id, siblings.map((row) => row.spot.id)));
        }
        break;
      case "evidence":
        sponsorshipPatch.evidenceUrl = input.evidenceUrl ?? locked.sponsorship.evidenceUrl;
        sponsorshipPatch.evidenceNote = locked.sponsorship.preparedEvidenceNote;
        sponsorshipPatch.evidenceSubmittedAt = now;
        break;
      case "dispute":
        sponsorshipPatch.disputedAt = now;
        sponsorshipPatch.disputeReason = locked.sponsorship.preparedDisputeReason;
        break;
      case "approve":
        sponsorshipPatch.status = "approved";
        spotPatch.status = "approved";
        break;
      case "release":
        sponsorshipPatch.status = "disbursed";
        spotPatch.status = "disbursed";
        break;
      case "resolve":
        sponsorshipPatch.resolution = input.resolution ?? null;
        sponsorshipPatch.resolvedAt = now;
        if (input.resolution === "refund") {
          // 100% back to the sponsor. The spot is free to be sponsored again.
          sponsorshipPatch.status = "refunded";
          spotPatch.status = "available";
          spotPatch.milestoneIndex = null;
        } else {
          sponsorshipPatch.status = "disbursed";
          spotPatch.status = "disbursed";
        }
        break;
    }

    const [sponsorship] = await tx
      .update(sponsorships)
      .set(sponsorshipPatch)
      .where(eq(sponsorships.id, input.sponsorshipId))
      .returning();
    const [spot] = await tx.update(spots).set(spotPatch).where(eq(spots.id, locked.spot.id)).returning();
    if (!sponsorship || !spot) throw new AppError("INTERNAL", "The sponsorship state was not saved.", 500);
    return { idempotent: false, sponsorship, spot };
  });
}

export async function applyFailedTransition(
  db: Database,
  input: {
    sponsorshipId: string;
    action: EscrowAction;
    hash: string;
    sourceAccount: string;
    explorerUrl: string;
    now?: Date;
  },
): Promise<TransitionResult> {
  const now = input.now ?? new Date();
  return db.transaction(async (tx) => {
    const locked = await lockPair(tx as unknown as Database, input.sponsorshipId);
    const [existing] = await tx.select().from(chainTransactions).where(eq(chainTransactions.hash, input.hash)).limit(1);
    if (existing) {
      return { idempotent: true, sponsorship: locked.sponsorship, spot: locked.spot };
    }

    await tx.insert(chainTransactions).values({
      sponsorshipId: input.sponsorshipId,
      operation: input.action,
      hash: input.hash,
      status: "failed",
      sourceAccount: input.sourceAccount,
      explorerUrl: input.explorerUrl,
      contractId: locked.sponsorship.escrowContractId,
    });

    const sponsorshipPatch: Partial<typeof sponsorships.$inferInsert> = {
      preparedAction: null,
      preparedHash: null,
      preparedEvidenceUrl: null,
      preparedEvidenceNote: null,
      preparedDisputeReason: null,
      preparedResolution: null,
      updatedAt: now,
    };
    const spotPatch: Partial<typeof spots.$inferInsert> = { updatedAt: now };

    if (input.action === "deploy" && locked.sponsorship.status === "pending" && !locked.sponsorship.escrowContractId) {
      sponsorshipPatch.status = "failed";
      spotPatch.status = "available";
      spotPatch.milestoneIndex = null;
      const siblings = await lockSiblings(tx as unknown as Database, locked.sponsorship, locked.spot);
      if (siblings.length) {
        await tx
          .update(sponsorships)
          .set({ status: "failed", preparedAction: null, preparedHash: null, updatedAt: now })
          .where(inArray(sponsorships.id, siblings.map((row) => row.sponsorship.id)));
        await tx
          .update(spots)
          .set({ status: "available", milestoneIndex: null, updatedAt: now })
          .where(inArray(spots.id, siblings.map((row) => row.spot.id)));
      }
    }

    const [sponsorship] = await tx
      .update(sponsorships)
      .set(sponsorshipPatch)
      .where(eq(sponsorships.id, input.sponsorshipId))
      .returning();
    const [spot] = await tx.update(spots).set(spotPatch).where(eq(spots.id, locked.spot.id)).returning();
    if (!sponsorship || !spot) throw new AppError("INTERNAL", "The failed transaction was not saved.", 500);
    return { idempotent: false, sponsorship, spot };
  });
}
