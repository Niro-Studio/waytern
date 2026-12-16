import { eq } from "drizzle-orm";
import { chainTransactions, spots, sponsorships, type Sponsorship, type Spot } from "@/lib/db/schema";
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
      updatedAt: now,
    };
    const spotPatch: Partial<typeof spots.$inferInsert> = { updatedAt: now };

    switch (input.action) {
      case "deploy":
        sponsorshipPatch.escrowContractId = input.contractId;
        sponsorshipPatch.reservedUntil = new Date(now.getTime() + input.reservationTtlSeconds * 1000);
        break;
      case "fund":
        sponsorshipPatch.status = "funded";
        spotPatch.status = "funded";
        break;
      case "evidence":
        sponsorshipPatch.evidenceUrl = input.evidenceUrl ?? locked.sponsorship.evidenceUrl;
        sponsorshipPatch.evidenceSubmittedAt = now;
        break;
      case "approve":
        sponsorshipPatch.status = "approved";
        spotPatch.status = "approved";
        break;
      case "release":
        sponsorshipPatch.status = "disbursed";
        spotPatch.status = "disbursed";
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
      updatedAt: now,
    };
    const spotPatch: Partial<typeof spots.$inferInsert> = { updatedAt: now };

    if (input.action === "deploy" && locked.sponsorship.status === "pending" && !locked.sponsorship.escrowContractId) {
      sponsorshipPatch.status = "failed";
      spotPatch.status = "available";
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
