import { eq } from "drizzle-orm";
import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { getNetwork } from "@/lib/config";
import { chainTransactions, spots } from "@/lib/db/schema";
import { prepareEscrowAction, submitSignedAction } from "@/lib/domain/escrow-flow";
import { reserveSpot } from "@/lib/domain/reserve";
import { applyVerifiedTransition } from "@/lib/domain/transitions";
import { account, contractId, db, errorCode, makeCampaign, markPrepared, signedInvoke, txHash, zeroProbe } from "@/tests/helpers";

const inspection = {
  exists: true,
  hasTrustline: true,
  balanceStroops: 1_000_000_000_000n,
  nativeStroops: 50_000_000n,
};

describe("escrow roles and release", () => {
  it("rejects the wrong role, a second release, and a repeated hash", async () => {
    const builderKey = Keypair.random();
    const sponsorKey = Keypair.random();
    const created = await makeCampaign(builderKey.publicKey());
    const spot = created.spots[0];
    if (!spot) throw new Error("missing spot");
    const reserved = await reserveSpot(db, { spotId: spot.id, sponsorAddress: sponsorKey.publicKey() }, zeroProbe);
    const id = reserved.sponsorship.id;
    let trustlessCalls = 0;
    const deps = {
      network: getNetwork(),
      platformFeePercent: 0,
      milestoneIndex: "0",
      inspect: async () => inspection,
      buildUnsigned: async () => {
        trustlessCalls += 1;
        return "unused";
      },
    };

    expect(await errorCode(() => prepareEscrowAction(db, { sponsorshipId: id, action: "approve", signer: builderKey.publicKey() }, deps))).toBe(
      "WRONG_ROLE",
    );
    expect(await errorCode(() => prepareEscrowAction(db, { sponsorshipId: id, action: "release", signer: builderKey.publicKey() }, deps))).toBe(
      "WRONG_ROLE",
    );
    expect(trustlessCalls).toBe(0);

    const escrow = contractId();
    await step(id, "deploy", sponsorKey.publicKey(), { contractId: escrow });
    await step(id, "fund", sponsorKey.publicKey());
    expect(await errorCode(() =>
      prepareEscrowAction(db, { sponsorshipId: id, action: "evidence", signer: sponsorKey.publicKey(), evidenceUrl: "https://example.com/a" }, deps),
    )).toBe("WRONG_ROLE");
    await step(id, "evidence", builderKey.publicKey(), { evidenceUrl: "https://example.com/waytern-test-acceptance" });
    expect(await errorCode(() => prepareEscrowAction(db, { sponsorshipId: id, action: "release", signer: builderKey.publicKey() }, deps))).toBe(
      "WRONG_ROLE",
    );
    await step(id, "approve", sponsorKey.publicKey());
    const releaseHash = txHash();
    const released = await step(id, "release", sponsorKey.publicKey(), { hash: releaseHash });
    expect(released.spot.status).toBe("disbursed");

    const repeat = await applyVerifiedTransition(db, base(id, "release", sponsorKey.publicKey(), releaseHash));
    expect(repeat.idempotent).toBe(true);
    expect(repeat.spot.status).toBe("disbursed");
    const rows = await db.select().from(chainTransactions).where(eq(chainTransactions.hash, releaseHash));
    expect(rows).toHaveLength(1);

    expect(await errorCode(() => step(id, "release", sponsorKey.publicKey()))).toBe("INVALID_STATE");
    trustlessCalls = 0;
    expect(await errorCode(() => prepareEscrowAction(db, { sponsorshipId: id, action: "release", signer: sponsorKey.publicKey() }, deps))).toBe(
      "INVALID_STATE",
    );
    expect(trustlessCalls).toBe(0);
  });

  it("does not mark a spot funded when the signed transaction fails or does not match", async () => {
    const builder = account();
    const sponsor = Keypair.random();
    const created = await makeCampaign(builder);
    const spot = created.spots[0];
    if (!spot) throw new Error("missing spot");
    const reserved = await reserveSpot(db, { spotId: spot.id, sponsorAddress: sponsor.publicKey() }, zeroProbe);
    const escrow = contractId();
    await step(reserved.sponsorship.id, "deploy", sponsor.publicKey(), { contractId: escrow });

    const signed = signedInvoke(sponsor);
    await markPrepared(reserved.sponsorship.id, "fund", signed.hash, escrow);
    let submits = 0;
    const failed = await errorCode(() =>
      submitSignedAction(
        db,
        { sponsorshipId: reserved.sponsorship.id, action: "fund", signer: sponsor.publicKey(), signedXdr: signed.xdr },
        submitDeps(signed.hash, false, () => {
          submits += 1;
        }),
      ),
    );
    expect(failed).toBe("TX_FAILED");
    expect(submits).toBe(1);
    const [afterFail] = await db.select().from(chainTransactions).where(eq(chainTransactions.hash, signed.hash));
    expect(afterFail?.status).toBe("failed");

    const other = signedInvoke(sponsor);
    await markPrepared(reserved.sponsorship.id, "fund", txHash(), escrow);
    expect(await errorCode(() =>
      submitSignedAction(
        db,
        { sponsorshipId: reserved.sponsorship.id, action: "fund", signer: sponsor.publicKey(), signedXdr: other.xdr },
        submitDeps(other.hash, true, () => {
          submits += 1;
        }),
      ),
    )).toBe("STALE_TRANSACTION");
    const stored = await db.select().from(chainTransactions).where(eq(chainTransactions.hash, other.hash));
    expect(stored).toHaveLength(0);
    const [storedSpot] = await db.select().from(spots).where(eq(spots.id, spot.id));
    expect(storedSpot?.status).toBe("pending");
    const reloaded = await reserveSpot(db, { spotId: created.spots[1]!.id, sponsorAddress: account() }, zeroProbe);
    expect(reloaded.sponsorship.status).toBe("pending");
    const [originalSpot] = await db.select().from(chainTransactions).where(eq(chainTransactions.hash, signed.hash));
    expect(originalSpot?.status).toBe("failed");
  });
});

function base(sponsorshipId: string, action: "deploy" | "fund" | "evidence" | "approve" | "release", sourceAccount: string, hash = txHash()) {
  return {
    sponsorshipId,
    action,
    hash,
    sourceAccount,
    explorerUrl: `https://stellar.expert/explorer/testnet/tx/${hash}`,
    reservationTtlSeconds: 900,
  };
}

function step(
  sponsorshipId: string,
  action: "deploy" | "fund" | "evidence" | "approve" | "release",
  sourceAccount: string,
  extra: { contractId?: string; evidenceUrl?: string; hash?: string } = {},
) {
  return applyVerifiedTransition(db, {
    ...base(sponsorshipId, action, sourceAccount, extra.hash),
    contractId: extra.contractId,
    evidenceUrl: extra.evidenceUrl,
  });
}

function submitDeps(hash: string, successful: boolean, onSubmit: () => void) {
  return {
    network: getNetwork(),
    reservationTtlSeconds: 900,
    fetchHorizon: async () => null,
    submit: async () => {
      onSubmit();
      return {} as never;
    },
    getTransaction: async () => ({}) as never,
    observe: () => ({ hash, successful, returnContractId: null, transfers: [] }),
    indexTransaction: async () => undefined,
  };
}
