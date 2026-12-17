import { eq } from "drizzle-orm";
import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { getNetwork, networkPreset } from "@/lib/config";
import { campaigns, spots, sponsorships } from "@/lib/db/schema";
import { prepareEscrowAction } from "@/lib/domain/escrow-flow";
import { reserveCampaign } from "@/lib/domain/fund-campaign";
import { loadCampaign } from "@/lib/domain/queries";
import { cancelSignature, reserveSpot } from "@/lib/domain/reserve";
import { applyVerifiedTransition } from "@/lib/domain/transitions";
import {
  assertDisputeReason,
  assertEvidenceNote,
  buildMultiMilestones,
  buildSponsorWall,
  canFundWholeCampaign,
  milestoneStatus,
  nextActionFor,
} from "@/lib/domain/milestones";
import { trustlessRequestFor } from "@/lib/trustless/payloads";
import { buildEscrowRoles } from "@/lib/trustless/roles";
import { account, contractId, db, errorCode, makeCampaign, signedInvoke, syncErrorCode, txHash, zeroProbe } from "@/tests/helpers";

const network = networkPreset("testnet");
const roles = buildEscrowRoles({
  sponsor: account(),
  builder: account(),
  platformAddress: account(),
  disputeResolverAddress: account(),
});

const inspection = { exists: true, hasTrustline: true, balanceStroops: 1_000_000_000_000n, nativeStroops: 50_000_000n };

function requestInput(action: Parameters<typeof trustlessRequestFor>[0]["action"], mode: "single" | "multi") {
  return {
    action,
    mode,
    signer: roles.approver,
    engagementId: "eng-1",
    title: "Campaign",
    description: "Release after proof",
    roles,
    amount: "250.5",
    milestones: [
      { description: "Flight: proof", amount: "100" },
      { description: "Lodging: proof", amount: "150.5" },
    ],
    platformFeePercent: 0,
    milestoneIndex: "1",
    contractId: "CTEST",
    evidenceUrl: "https://example.com/proof",
    network,
  };
}

describe("multi-release payloads", () => {
  it("deploys one contract with every milestone, its amount and its receiver", () => {
    const { path, body } = trustlessRequestFor(requestInput("deploy", "multi"));
    expect(path).toBe("/deployer/multi-release");
    expect(body.milestones).toEqual([
      { description: "Flight: proof", amount: "100.00", receiver: roles.receiver },
      { description: "Lodging: proof", amount: "150.50", receiver: roles.receiver },
    ]);
    expect(body).not.toHaveProperty("amount");
    expect(body.trustline).toEqual({ symbol: network.usdcCode, address: network.usdcIssuer });
  });

  it("funds the total and addresses each milestone by index", () => {
    expect(trustlessRequestFor(requestInput("fund", "multi"))).toEqual({
      path: "/escrow/multi-release/fund-escrow",
      body: { contractId: "CTEST", signer: roles.approver, amount: "250.50" },
    });
    expect(trustlessRequestFor(requestInput("evidence", "multi")).body).toMatchObject({
      milestoneIndex: "1",
      newStatus: "Completed",
      newEvidence: "https://example.com/proof",
    });
    expect(trustlessRequestFor(requestInput("approve", "multi")).path).toBe("/escrow/multi-release/approve-milestone");
    expect(trustlessRequestFor(requestInput("release", "multi"))).toMatchObject({
      path: "/escrow/multi-release/release-milestone-funds",
      body: { milestoneIndex: "1", releaseSigner: roles.approver },
    });
    expect(trustlessRequestFor(requestInput("dispute", "multi"))).toMatchObject({
      path: "/escrow/multi-release/dispute-milestone",
      body: { milestoneIndex: "1" },
    });
  });

  it("keeps the single-release paths unchanged and adds a single-release dispute", () => {
    expect(trustlessRequestFor({ ...requestInput("deploy", "single"), mode: undefined }).path).toBe("/deployer/single-release");
    expect(trustlessRequestFor(requestInput("release", "single")).path).toBe("/escrow/single-release/release-funds");
    expect(trustlessRequestFor(requestInput("dispute", "single")).path).toBe("/escrow/single-release/dispute-escrow");
  });
});

describe("milestone helpers", () => {
  it("derives the badge from the spot and its sponsorship", () => {
    expect(milestoneStatus("available", null)).toBe("open");
    expect(milestoneStatus("pending", { evidenceUrl: null })).toBe("pending");
    expect(milestoneStatus("funded", { evidenceUrl: null })).toBe("funded");
    expect(milestoneStatus("funded", { evidenceUrl: "https://x.test", evidenceSubmittedAt: "2027-01-01" })).toBe("proof");
    expect(milestoneStatus("approved", { evidenceUrl: "https://x.test" })).toBe("approved");
    expect(milestoneStatus("disbursed", { evidenceUrl: "https://x.test" })).toBe("released");
    expect(milestoneStatus("funded", { disputedAt: "2027-01-01" })).toBe("disputed");
  });

  it("says who has to act next", () => {
    expect(nextActionFor("funded", "builder")).toBe("submit_proof");
    expect(nextActionFor("funded", "sponsor")).toBeNull();
    expect(nextActionFor("proof", "sponsor")).toBe("review");
    expect(nextActionFor("approved", "sponsor")).toBe("release");
    expect(nextActionFor("disputed", "sponsor")).toBeNull();
  });

  it("allows funding the whole campaign only while every milestone is open", () => {
    expect(canFundWholeCampaign(["available", "available"])).toBe(true);
    expect(canFundWholeCampaign(["available"])).toBe(false);
    expect(canFundWholeCampaign(["available", "pending"])).toBe(false);
    expect(canFundWholeCampaign(["available", "funded"])).toBe(false);
  });

  it("validates notes and dispute reasons", () => {
    expect(assertEvidenceNote("  ")).toBeNull();
    expect(assertEvidenceNote(" boarding pass ")).toBe("boarding pass");
    expect(syncErrorCode(() => assertEvidenceNote("x".repeat(281)))).toBe("INVALID_NOTE");
    expect(syncErrorCode(() => assertDisputeReason("short"))).toBe("INVALID_REASON");
    expect(assertDisputeReason("  The booking does not match the condition.  ")).toBe("The booking does not match the condition.");
    expect(syncErrorCode(() => assertDisputeReason("x".repeat(501)))).toBe("INVALID_REASON");
  });

  it("builds milestones in order from the spots", () => {
    const list = buildMultiMilestones(
      [
        { id: "b", name: "Lodging", covers: "Nights", releaseCondition: null, priceUsdc: "200", sortOrder: 1 },
        { id: "a", name: "Flight", covers: "Flight", releaseCondition: "Boarding pass", priceUsdc: "100", sortOrder: 0 },
      ],
      "Fallback proof",
    );
    expect(list).toEqual([
      { description: "Flight: Boarding pass", amount: "100" },
      { description: "Lodging: Fallback proof", amount: "200" },
    ]);
  });

  it("builds the sponsors wall, collapsing a full-campaign sponsor into one entry", () => {
    const sponsorship = (address: string, mode: string, note: string | null = null) => ({
      sponsorAddress: address,
      sponsorName: address === "GA" ? "Acme" : null,
      sponsorUrl: null,
      sponsorLogoUrl: null,
      recognitionNote: note,
      escrowMode: mode,
    });
    const wall = buildSponsorWall([
      { name: "Flight", sponsorGets: "Sticker on the laptop", priceUsdc: "100", status: "funded", sponsorship: sponsorship("GA", "multi", "Logo in the report") },
      { name: "Lodging", sponsorGets: "Mention", priceUsdc: "150", status: "disbursed", sponsorship: sponsorship("GA", "multi") },
    ]);
    expect(wall).toHaveLength(1);
    expect(wall[0]).toMatchObject({ coverage: "full", name: "Acme", amountUsdc: "250.00", recognition: "Logo in the report", released: false });

    const partial = buildSponsorWall([
      { name: "Flight", sponsorGets: "Sticker on the laptop", priceUsdc: "100", status: "approved", sponsorship: sponsorship("GB", "single") },
      { name: "Lodging", sponsorGets: "Mention", priceUsdc: "150", status: "available", sponsorship: null },
      { name: "Ticket", sponsorGets: "Mention", priceUsdc: "50", status: "pending", sponsorship: sponsorship("GC", "single") },
    ]);
    expect(partial).toHaveLength(1);
    expect(partial[0]).toMatchObject({ coverage: "milestones", milestones: ["Flight"], recognition: "Sticker on the laptop" });
    expect(buildSponsorWall([])).toEqual([]);
  });
});

describe("whole-campaign escrow", () => {
  async function setup() {
    const builder = Keypair.random();
    const sponsor = Keypair.random();
    const created = await makeCampaign(builder.publicKey(), "100");
    return { builder, sponsor, created };
  }

  function step(
    sponsorshipId: string,
    action: "deploy" | "fund" | "evidence" | "approve" | "release" | "dispute",
    source: string,
    extra: { contractId?: string; evidenceUrl?: string } = {},
  ) {
    const hash = txHash();
    return applyVerifiedTransition(db, {
      sponsorshipId,
      action,
      hash,
      sourceAccount: source,
      explorerUrl: `https://stellar.expert/explorer/testnet/tx/${hash}`,
      contractId: extra.contractId,
      evidenceUrl: extra.evidenceUrl,
      reservationTtlSeconds: 900,
    });
  }

  it("reserves every milestone for one sponsor and refuses a second attempt", async () => {
    const { sponsor, created } = await setup();
    const reserved = await reserveCampaign(
      db,
      { slug: created.campaign.slug, sponsorAddress: sponsor.publicKey(), recognitionNote: "Sticker on the suitcase" },
      zeroProbe,
    );
    expect(reserved.sponsorships).toHaveLength(2);
    expect(reserved.totalUsdc).toBe("200.00");
    expect(reserved.sponsorships.map((item) => item.milestoneIndex)).toEqual([0, 1]);
    expect(reserved.sponsorships.every((item) => item.escrowMode === "multi" && item.recognitionNote === "Sticker on the suitcase")).toBe(true);
    expect(reserved.spots.every((spot) => spot.status === "pending")).toBe(true);

    expect(await errorCode(() => reserveCampaign(db, { slug: created.campaign.slug, sponsorAddress: account() }, zeroProbe))).toBe(
      "CAMPAIGN_NOT_OPEN",
    );
    expect(await errorCode(() => reserveSpot(db, { spotId: created.spots[0]!.id, sponsorAddress: account() }, zeroProbe))).toBe(
      "SPOT_UNAVAILABLE",
    );
  });

  it("refuses the builder and a campaign where a milestone is already sponsored", async () => {
    const { builder, created } = await setup();
    expect(await errorCode(() => reserveCampaign(db, { slug: created.campaign.slug, sponsorAddress: builder.publicKey() }, zeroProbe))).toBe(
      "SAME_PARTY",
    );
    await reserveSpot(db, { spotId: created.spots[0]!.id, sponsorAddress: account() }, zeroProbe);
    expect(await errorCode(() => reserveCampaign(db, { slug: created.campaign.slug, sponsorAddress: account() }, zeroProbe))).toBe(
      "CAMPAIGN_NOT_OPEN",
    );
    expect(await errorCode(() => reserveCampaign(db, { slug: "does-not-exist", sponsorAddress: account() }, zeroProbe))).toBe("NOT_FOUND");
  });

  it("prepares deploy with every milestone and fund with the total, from the first milestone only", async () => {
    const { builder, sponsor, created } = await setup();
    const reserved = await reserveCampaign(db, { slug: created.campaign.slug, sponsorAddress: sponsor.publicKey() }, zeroProbe);
    const [anchor, second] = reserved.sponsorships;
    if (!anchor || !second) throw new Error("missing sponsorships");
    const requests: Array<{ path: string; body: Record<string, unknown> }> = [];
    const unsigned = signedInvoke(sponsor).xdr;
    const deps = {
      network: getNetwork(),
      platformFeePercent: 0,
      milestoneIndex: "0",
      inspect: async () => inspection,
      buildUnsigned: async (request: { path: string; body: Record<string, unknown> }) => {
        requests.push(request);
        return unsigned;
      },
    };

    expect(await errorCode(() => prepareEscrowAction(db, { sponsorshipId: second.id, action: "deploy", signer: sponsor.publicKey() }, deps))).toBe(
      "INVALID_STATE",
    );
    expect(await errorCode(() => prepareEscrowAction(db, { sponsorshipId: anchor.id, action: "deploy", signer: builder.publicKey() }, deps))).toBe(
      "WRONG_ROLE",
    );
    expect(requests).toHaveLength(0);

    await prepareEscrowAction(db, { sponsorshipId: anchor.id, action: "deploy", signer: sponsor.publicKey() }, deps);
    expect(requests[0]?.path).toBe("/deployer/multi-release");
    expect((requests[0]?.body.milestones as unknown[]).length).toBe(2);

    const escrow = contractId();
    await step(anchor.id, "deploy", sponsor.publicKey(), { contractId: escrow });
    const afterDeploy = await db.select().from(sponsorships).where(eq(sponsorships.spotId, created.spots[1]!.id));
    expect(afterDeploy[0]?.escrowContractId).toBe(escrow);
    const [campaignRow] = await db.select().from(campaigns).where(eq(campaigns.id, created.campaign.id));
    expect(campaignRow).toMatchObject({ escrowMode: "multi", escrowContractId: escrow });

    const review = await prepareEscrowAction(db, { sponsorshipId: anchor.id, action: "fund", signer: sponsor.publicKey() }, deps);
    expect(requests[1]).toMatchObject({ path: "/escrow/multi-release/fund-escrow", body: { amount: "200.00", contractId: escrow } });
    expect(review.review.amount).toBe("200.00");
  });

  it("funds every milestone at once, then releases and disputes them one by one", async () => {
    const { builder, sponsor, created } = await setup();
    const reserved = await reserveCampaign(db, { slug: created.campaign.slug, sponsorAddress: sponsor.publicKey() }, zeroProbe);
    const [anchor, second] = reserved.sponsorships;
    if (!anchor || !second) throw new Error("missing sponsorships");
    const escrow = contractId();
    await step(anchor.id, "deploy", sponsor.publicKey(), { contractId: escrow });
    await step(anchor.id, "fund", sponsor.publicKey());
    const funded = await db.select().from(spots).where(eq(spots.campaignId, created.campaign.id));
    expect(funded.map((spot) => spot.status)).toEqual(["funded", "funded"]);

    // Milestone 0 goes all the way to release.
    await step(anchor.id, "evidence", builder.publicKey(), { evidenceUrl: "https://example.com/flight" });
    await step(anchor.id, "approve", sponsor.publicKey());
    await step(anchor.id, "release", sponsor.publicKey());

    // Milestone 1 is disputed after its proof: it can no longer be approved or released.
    await step(second.id, "evidence", builder.publicKey(), { evidenceUrl: "https://example.com/lodging" });
    expect(await errorCode(() => step(second.id, "dispute", builder.publicKey()))).toBe("WRONG_ROLE");
    await db.update(sponsorships).set({ preparedDisputeReason: "The booking is for other dates." }).where(eq(sponsorships.id, second.id));
    const disputed = await step(second.id, "dispute", sponsor.publicKey());
    expect(disputed.sponsorship.disputedAt).toBeInstanceOf(Date);
    expect(disputed.sponsorship.disputeReason).toBe("The booking is for other dates.");
    expect(await errorCode(() => step(second.id, "approve", sponsor.publicKey()))).toBe("INVALID_STATE");
    expect(await errorCode(() => step(second.id, "dispute", sponsor.publicKey()))).toBe("INVALID_STATE");

    const view = await loadCampaign(db, created.campaign.slug, zeroProbe);
    expect(view?.spots.map((spot) => spot.milestone)).toEqual(["released", "disputed"]);
    expect(view?.wall).toHaveLength(1);
    expect(view?.wall[0]?.coverage).toBe("full");
    expect(view?.canFundAll).toBe(false);
    // Deploy and fund belong to the first milestone, but every milestone links to those receipts.
    const secondTxOps = view?.spots[1]?.transactions.map((tx) => tx.operation).sort();
    expect(secondTxOps).toEqual(["deploy", "dispute", "evidence", "fund"]);
  });

  it("does not let a dispute open before funding or after release, in single-release too", async () => {
    const builder = Keypair.random();
    const sponsor = Keypair.random();
    const created = await makeCampaign(builder.publicKey());
    const reserved = await reserveSpot(db, { spotId: created.spots[0]!.id, sponsorAddress: sponsor.publicKey() }, zeroProbe);
    const id = reserved.sponsorship.id;
    expect(await errorCode(() => step(id, "dispute", sponsor.publicKey()))).toBe("INVALID_STATE");
    await step(id, "deploy", sponsor.publicKey(), { contractId: contractId() });
    await step(id, "fund", sponsor.publicKey());
    await step(id, "evidence", builder.publicKey(), { evidenceUrl: "https://example.com/proof" });
    await step(id, "approve", sponsor.publicKey());
    await step(id, "release", sponsor.publicKey());
    expect(await errorCode(() => step(id, "dispute", sponsor.publicKey()))).toBe("INVALID_STATE");
  });

  it("releases every milestone together when the sponsor cancels before the deploy", async () => {
    const { sponsor, created } = await setup();
    const reserved = await reserveCampaign(db, { slug: created.campaign.slug, sponsorAddress: sponsor.publicKey() }, zeroProbe);
    const anchor = reserved.anchor;
    const result = await cancelSignature(db, { sponsorshipId: anchor.id, signer: sponsor.publicKey(), step: "deploy" });
    expect(result.releasedReservation).toBe(true);
    const rows = await db.select().from(spots).where(eq(spots.campaignId, created.campaign.id));
    expect(rows.map((spot) => spot.status)).toEqual(["available", "available"]);
    const again = await reserveCampaign(db, { slug: created.campaign.slug, sponsorAddress: account() }, zeroProbe);
    expect(again.sponsorships).toHaveLength(2);
  });
});
