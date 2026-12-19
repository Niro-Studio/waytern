import { eq } from "drizzle-orm";
import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { getNetwork, networkPreset } from "@/lib/config";
import { chainTransactions, spots, sponsorships } from "@/lib/db/schema";
import { prepareEscrowAction, resolutionDistributions } from "@/lib/domain/escrow-flow";
import { assertActionAllowed } from "@/lib/domain/guards";
import { reserveSpot } from "@/lib/domain/reserve";
import { applyVerifiedTransition } from "@/lib/domain/transitions";
import { trustlessRequestFor } from "@/lib/trustless/payloads";
import { buildEscrowRoles } from "@/lib/trustless/roles";
import { account, contractId, db, errorCode, makeCampaign, signedInvoke, syncErrorCode, txHash, zeroProbe } from "@/tests/helpers";

const network = networkPreset("testnet");
const inspection = { exists: true, hasTrustline: true, balanceStroops: 1_000_000_000_000n, nativeStroops: 50_000_000n };

const sponsorAddress = account();
const receiverAddress = account();
const roles = buildEscrowRoles({
  sponsor: sponsorAddress,
  builder: receiverAddress,
  platformAddress: account(),
  disputeResolverAddress: account(),
});

function request(mode: "single" | "multi") {
  return trustlessRequestFor({
    action: "resolve",
    mode,
    signer: roles.disputeResolver,
    engagementId: "eng-1",
    title: "Campaign",
    description: "Release after proof",
    roles,
    amount: "100",
    platformFeePercent: 0,
    milestoneIndex: "1",
    contractId: "CTEST",
    distributions: [{ address: sponsorAddress, amount: "100.00" }],
    network,
  });
}

describe("resolve dispute payloads", () => {
  it("single release uses resolve-dispute with numeric amounts and the resolver as signer", () => {
    expect(request("single")).toEqual({
      path: "/escrow/single-release/resolve-dispute",
      body: {
        contractId: "CTEST",
        disputeResolver: roles.disputeResolver,
        distributions: [{ address: sponsorAddress, amount: 100 }],
      },
    });
  });

  it("multi release resolves one milestone by index", () => {
    expect(request("multi")).toEqual({
      path: "/escrow/multi-release/resolve-milestone-dispute",
      body: {
        contractId: "CTEST",
        disputeResolver: roles.disputeResolver,
        milestoneIndex: "1",
        distributions: [{ address: sponsorAddress, amount: 100 }],
      },
    });
  });

  it("pays 100% of the gross balance to the sponsor on refund and to the creator on release", () => {
    const parties = { sponsorAddress, receiverAddress };
    expect(resolutionDistributions("refund", parties, "100", 0)).toEqual([{ address: sponsorAddress, amount: "100.00" }]);
    expect(resolutionDistributions("release", parties, "250.50", 0)).toEqual([{ address: receiverAddress, amount: "250.50" }]);
  });

  it("never subtracts the platform fee, because Trustless Work deducts fees on-chain", () => {
    const parties = { sponsorAddress, receiverAddress };
    expect(resolutionDistributions("release", parties, "100", 10)).toEqual([{ address: receiverAddress, amount: "100.00" }]);
    expect(resolutionDistributions("refund", parties, "250.50", 2.5)).toEqual([{ address: sponsorAddress, amount: "250.50" }]);
    expect(resolutionDistributions("refund", parties, "0.07", 100)).toEqual([{ address: sponsorAddress, amount: "0.07" }]);
  });
});

describe("resolve dispute flow", () => {
  async function disputed() {
    const builder = Keypair.random();
    const sponsor = Keypair.random();
    const resolver = Keypair.random();
    const created = await makeCampaign(builder.publicKey(), "100");
    const spot = created.spots[0]!;
    const reserved = await reserveSpot(db, { spotId: spot.id, sponsorAddress: sponsor.publicKey() }, zeroProbe);
    const sponsorshipId = reserved.sponsorship.id;
    const escrow = contractId();
    await db.update(sponsorships).set({ disputeResolverAddress: resolver.publicKey() }).where(eq(sponsorships.id, sponsorshipId));
    const step = (action: "deploy" | "fund" | "dispute", source: string) => {
      const hash = txHash();
      return applyVerifiedTransition(db, {
        sponsorshipId,
        action,
        hash,
        sourceAccount: source,
        explorerUrl: `https://stellar.expert/explorer/testnet/tx/${hash}`,
        contractId: action === "deploy" ? escrow : undefined,
        reservationTtlSeconds: 900,
      });
    };
    await step("deploy", sponsor.publicKey());
    await step("fund", sponsor.publicKey());
    await step("dispute", sponsor.publicKey());
    const [row] = await db.select().from(sponsorships).where(eq(sponsorships.id, sponsorshipId));
    return { sponsor, builder, resolver, spotId: spot.id, sponsorshipId, sponsorship: row!, escrow };
  }

  function resolve(sponsorshipId: string, resolution: "refund" | "release", source: string) {
    const hash = txHash();
    return applyVerifiedTransition(db, {
      sponsorshipId,
      action: "resolve",
      resolution,
      hash,
      sourceAccount: source,
      explorerUrl: `https://stellar.expert/explorer/testnet/tx/${hash}`,
      amountUsdc: "100.00",
      reservationTtlSeconds: 900,
    });
  }

  it("lets only the dispute resolver resolve, and only while disputed", async () => {
    const ctx = await disputed();
    expect(syncErrorCode(() => assertActionAllowed("resolve", ctx.sponsorship, ctx.sponsor.publicKey()))).toBe("WRONG_ROLE");
    expect(syncErrorCode(() => assertActionAllowed("resolve", ctx.sponsorship, ctx.builder.publicKey()))).toBe("WRONG_ROLE");
    expect(() => assertActionAllowed("resolve", ctx.sponsorship, ctx.resolver.publicKey())).not.toThrow();
    expect(syncErrorCode(() => assertActionAllowed("resolve", { ...ctx.sponsorship, disputedAt: null }, ctx.resolver.publicKey()))).toBe(
      "INVALID_STATE",
    );
    expect(await errorCode(() => resolve(ctx.sponsorshipId, "refund", ctx.sponsor.publicKey()))).toBe("WRONG_ROLE");
  });

  it("prepares a resolution for the resolver only and stores the chosen side", async () => {
    const ctx = await disputed();
    const requests: Array<{ path: string; body: Record<string, unknown> }> = [];
    const unsigned = signedInvoke(ctx.resolver).xdr;
    const deps = {
      network: getNetwork(),
      platformFeePercent: 0,
      milestoneIndex: "0",
      inspect: async () => inspection,
      buildUnsigned: async (built: { path: string; body: Record<string, unknown> }) => {
        requests.push(built);
        return unsigned;
      },
    };
    const input = { sponsorshipId: ctx.sponsorshipId, action: "resolve" as const };
    expect(await errorCode(() => prepareEscrowAction(db, { ...input, signer: ctx.sponsor.publicKey(), resolution: "refund" }, deps))).toBe("WRONG_ROLE");
    expect(await errorCode(() => prepareEscrowAction(db, { ...input, signer: ctx.resolver.publicKey() }, deps))).toBe("INVALID_RESOLUTION");
    expect(requests).toHaveLength(0);

    await prepareEscrowAction(db, { ...input, signer: ctx.resolver.publicKey(), resolution: "refund" }, deps);
    expect(requests[0]?.path).toBe("/escrow/single-release/resolve-dispute");
    expect(requests[0]?.body).toMatchObject({
      contractId: ctx.escrow,
      disputeResolver: ctx.resolver.publicKey(),
      distributions: [{ address: ctx.sponsor.publicKey(), amount: 100 }],
    });
    const [row] = await db.select().from(sponsorships).where(eq(sponsorships.id, ctx.sponsorshipId));
    expect(row?.preparedResolution).toBe("refund");
  });

  it("a refund marks the sponsorship refunded, frees the spot and records the activity", async () => {
    const ctx = await disputed();
    const result = await resolve(ctx.sponsorshipId, "refund", ctx.resolver.publicKey());
    expect(result.sponsorship).toMatchObject({ status: "refunded", resolution: "refund", preparedResolution: null });
    expect(result.sponsorship.resolvedAt).toBeInstanceOf(Date);
    expect(result.spot.status).toBe("available");
    const rows = await db.select().from(chainTransactions).where(eq(chainTransactions.sponsorshipId, ctx.sponsorshipId));
    const row = rows.find((item) => item.operation === "resolve");
    expect(row).toMatchObject({ status: "verified", amountUsdc: "100.0000000" });
    expect(row?.explorerUrl).toContain("stellar.expert");
  });

  it("a release to the creator disburses the spot and cannot be resolved twice", async () => {
    const ctx = await disputed();
    const result = await resolve(ctx.sponsorshipId, "release", ctx.resolver.publicKey());
    expect(result.sponsorship).toMatchObject({ status: "disbursed", resolution: "release" });
    expect(result.spot.status).toBe("disbursed");
    expect(await errorCode(() => resolve(ctx.sponsorshipId, "refund", ctx.resolver.publicKey()))).toBe("INVALID_STATE");
    const [spot] = await db.select().from(spots).where(eq(spots.id, ctx.spotId));
    expect(spot?.status).toBe("disbursed");
  });
});
