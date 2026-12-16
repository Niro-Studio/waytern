import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { spots, sponsorships } from "@/lib/db/schema";
import { cancelSignature, reconcileSpot, reserveSpot } from "@/lib/domain/reserve";
import { applyFailedTransition, applyVerifiedTransition } from "@/lib/domain/transitions";
import { toStroops } from "@/lib/money";
import { account, contractId, db, errorCode, makeCampaign, txHash, zeroProbe } from "@/tests/helpers";

describe("spot reservation", () => {
  it("does not let two buyers take the same spot", async () => {
    const builder = account();
    const created = await makeCampaign(builder);
    const spot = created.spots[0];
    if (!spot) throw new Error("missing spot");
    const buyers = [account(), account()];
    const settled = await Promise.allSettled(
      buyers.map((sponsorAddress) => reserveSpot(db, { spotId: spot.id, sponsorAddress }, zeroProbe)),
    );
    expect(settled.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const open = await db
      .select()
      .from(sponsorships)
      .where(eq(sponsorships.spotId, spot.id));
    expect(open.filter((row) => row.status === "pending")).toHaveLength(1);
    const [stored] = await db.select().from(spots).where(eq(spots.id, spot.id));
    expect(stored?.status).toBe("pending");
  });

  it("returns an unfunded expired reservation to available and keeps a funded one", async () => {
    const builder = account();
    const created = await makeCampaign(builder);
    const emptySpot = created.spots[0];
    const fundedSpot = created.spots[1];
    if (!emptySpot || !fundedSpot) throw new Error("missing spots");
    const sponsor = account();
    const empty = await reserveSpot(db, { spotId: emptySpot.id, sponsorAddress: sponsor }, zeroProbe);
    await db
      .update(sponsorships)
      .set({ reservedUntil: new Date(Date.now() - 60_000) })
      .where(eq(sponsorships.id, empty.sponsorship.id));
    const released = await reconcileSpot(db, emptySpot.id, zeroProbe);
    expect(released.status).toBe("available");
    const again = await reserveSpot(db, { spotId: emptySpot.id, sponsorAddress: account() }, zeroProbe);
    expect(again.spot.status).toBe("pending");

    const holding = await reserveSpot(db, { spotId: fundedSpot.id, sponsorAddress: sponsor }, zeroProbe);
    const escrow = contractId();
    await db
      .update(sponsorships)
      .set({ reservedUntil: new Date(Date.now() - 60_000), escrowContractId: escrow })
      .where(eq(sponsorships.id, holding.sponsorship.id));
    const kept = await reconcileSpot(db, fundedSpot.id, {
      escrowUsdcBalance: async () => toStroops(fundedSpot.priceUsdc),
    });
    expect(kept.status).toBe("funded");
    expect(await errorCode(() => reserveSpot(db, { spotId: fundedSpot.id, sponsorAddress: account() }, zeroProbe))).toBe(
      "SPOT_UNAVAILABLE",
    );
  });

  it("does not release a spot when the chain read fails", async () => {
    const builder = account();
    const created = await makeCampaign(builder);
    const spot = created.spots[0];
    if (!spot) throw new Error("missing spot");
    const reserved = await reserveSpot(db, { spotId: spot.id, sponsorAddress: account() }, zeroProbe);
    await db
      .update(sponsorships)
      .set({ reservedUntil: new Date(Date.now() - 60_000), escrowContractId: contractId() })
      .where(eq(sponsorships.id, reserved.sponsorship.id));
    await expect(
      reconcileSpot(db, spot.id, {
        escrowUsdcBalance: async () => {
          throw new Error("rpc down");
        },
      }),
    ).rejects.toThrow(/rpc down/);
    const [stored] = await db.select().from(spots).where(eq(spots.id, spot.id));
    expect(stored?.status).toBe("pending");
  });

  it("keeps state consistent when a signature is cancelled", async () => {
    const builder = account();
    const sponsor = account();
    const created = await makeCampaign(builder);
    const first = created.spots[0];
    const second = created.spots[1];
    if (!first || !second) throw new Error("missing spots");

    const pending = await reserveSpot(db, { spotId: first.id, sponsorAddress: sponsor }, zeroProbe);
    const cancelled = await cancelSignature(db, {
      sponsorshipId: pending.sponsorship.id,
      signer: sponsor,
      step: "deploy",
    });
    expect(cancelled).toEqual({ sponsorshipStatus: "cancelled", spotStatus: "available", releasedReservation: true });
    const replacement = await reserveSpot(db, { spotId: first.id, sponsorAddress: account() }, zeroProbe);
    expect(replacement.spot.status).toBe("pending");

    const deployed = await reserveSpot(db, { spotId: second.id, sponsorAddress: sponsor }, zeroProbe);
    await applyVerifiedTransition(db, {
      sponsorshipId: deployed.sponsorship.id,
      action: "deploy",
      hash: txHash(),
      sourceAccount: sponsor,
      explorerUrl: "https://stellar.expert/explorer/testnet/tx/local-deploy",
      contractId: contractId(),
      reservationTtlSeconds: 900,
    });
    const kept = await cancelSignature(db, {
      sponsorshipId: deployed.sponsorship.id,
      signer: sponsor,
      step: "fund",
    });
    expect(kept.spotStatus).toBe("pending");
    expect(kept.sponsorshipStatus).toBe("pending");
    expect(kept.releasedReservation).toBe(false);

    await applyVerifiedTransition(db, {
      sponsorshipId: deployed.sponsorship.id,
      action: "fund",
      hash: txHash(),
      sourceAccount: sponsor,
      explorerUrl: "https://stellar.expert/explorer/testnet/tx/local-fund",
      reservationTtlSeconds: 900,
    });
    const afterFund = await cancelSignature(db, {
      sponsorshipId: deployed.sponsorship.id,
      signer: sponsor,
      step: "release",
    });
    expect(afterFund.sponsorshipStatus).toBe("funded");
    expect(afterFund.spotStatus).toBe("funded");
  });

  it("frees the spot when deploy fails before a contract id exists", async () => {
    const builder = account();
    const created = await makeCampaign(builder);
    const spot = created.spots[0];
    if (!spot) throw new Error("missing spot");
    const reserved = await reserveSpot(db, { spotId: spot.id, sponsorAddress: account() }, zeroProbe);
    const failed = await applyFailedTransition(db, {
      sponsorshipId: reserved.sponsorship.id,
      action: "deploy",
      hash: txHash(),
      sourceAccount: reserved.sponsorship.sponsorAddress,
      explorerUrl: "https://stellar.expert/explorer/testnet/tx/local-fail",
    });
    expect(failed.sponsorship.status).toBe("failed");
    expect(failed.spot.status).toBe("available");
    const next = await reserveSpot(db, { spotId: spot.id, sponsorAddress: account() }, zeroProbe);
    expect(next.spot.status).toBe("pending");
  });

  it("rejects the builder sponsoring their own spot", async () => {
    const builder = account();
    const created = await makeCampaign(builder);
    const spot = created.spots[0];
    if (!spot) throw new Error("missing spot");
    expect(await errorCode(() => reserveSpot(db, { spotId: spot.id, sponsorAddress: builder }, zeroProbe))).toBe("SAME_PARTY");
  });
});
