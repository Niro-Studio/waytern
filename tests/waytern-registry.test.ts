import { createHash } from "node:crypto";
import { Keypair, scValToNative } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getRegistryContractId } from "@/lib/config";
import { buildRecordArgs, recordInRegistry, registryEvidenceHash, registryReceiptId, type RegistryRecord } from "@/lib/stellar/record-registry";
import {
  clearRegistryCache,
  deriveOnChainBadges,
  getCreatorStats,
  getRegistryReputation,
  getSponsorStats,
  getTotalReceipts,
  parseCreatorStats,
  parseSponsorStats,
  type CreatorStats,
  type RegistryReader,
  type SponsorStats,
} from "@/lib/stellar/waytern-registry";
import { account } from "@/tests/helpers";

const CONTRACT = "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75";
const creator = (completed: number, disputed = 0, earned = 0n): CreatorStats => ({ completedMilestones: completed, disputedMilestones: disputed, totalUsdcEarned: earned });
const sponsor = (n: number): SponsorStats => ({ sponsoredMilestones: n, disputedMilestones: 0, totalUsdcSponsored: 0n, totalUsdcRefunded: 0n });

const saved = { id: process.env.WAYTERN_REGISTRY_CONTRACT_ID, pub: process.env.NEXT_PUBLIC_WAYTERN_REGISTRY_CONTRACT_ID };
beforeEach(() => {
  clearRegistryCache();
  delete process.env.WAYTERN_REGISTRY_CONTRACT_ID;
  delete process.env.NEXT_PUBLIC_WAYTERN_REGISTRY_CONTRACT_ID;
});
afterEach(() => {
  for (const [key, value] of [["WAYTERN_REGISTRY_CONTRACT_ID", saved.id], ["NEXT_PUBLIC_WAYTERN_REGISTRY_CONTRACT_ID", saved.pub]] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("deriveOnChainBadges", () => {
  it("earns nothing without receipts", () => {
    expect(deriveOnChainBadges(creator(0), sponsor(0))).toEqual([]);
    expect(deriveOnChainBadges(null, null)).toEqual([]);
    expect(deriveOnChainBadges(undefined, undefined)).toEqual([]);
  });

  it("gives Verified Creator and Zero Disputes after one clean milestone", () => {
    expect(deriveOnChainBadges(creator(1), null)).toEqual(["verified_creator", "zero_disputes"]);
  });

  it("drops Zero Disputes when any milestone was disputed", () => {
    expect(deriveOnChainBadges(creator(2, 1), null)).toEqual(["verified_creator"]);
  });

  it("does not give a creator badge for disputes alone", () => {
    expect(deriveOnChainBadges(creator(0, 2), null)).toEqual([]);
  });

  it("adds Proven Track Record at three milestones, not at two", () => {
    expect(deriveOnChainBadges(creator(2), null)).not.toContain("proven_track_record");
    expect(deriveOnChainBadges(creator(3), null)).toEqual(["verified_creator", "zero_disputes", "proven_track_record"]);
  });

  it("gives sponsor badges at 1 and 3 sponsored milestones", () => {
    expect(deriveOnChainBadges(null, sponsor(1))).toEqual(["verified_sponsor"]);
    expect(deriveOnChainBadges(null, sponsor(2))).toEqual(["verified_sponsor"]);
    expect(deriveOnChainBadges(null, sponsor(3))).toEqual(["verified_sponsor", "community_backer"]);
  });

  it("combines creator and sponsor badges in a fixed order", () => {
    expect(deriveOnChainBadges(creator(3), sponsor(3))).toEqual(["verified_creator", "zero_disputes", "proven_track_record", "verified_sponsor", "community_backer"]);
  });

  it("is deterministic", () => {
    expect(deriveOnChainBadges(creator(4, 1), sponsor(5))).toEqual(deriveOnChainBadges(creator(4, 1), sponsor(5)));
  });
});

describe("registry hashing", () => {
  it("builds the receipt id as SHA-256 of escrow:milestone", () => {
    const expected = createHash("sha256").update(`${CONTRACT}:2`).digest();
    expect(registryReceiptId(CONTRACT, 2).equals(expected)).toBe(true);
    expect(registryReceiptId(CONTRACT, 2)).toHaveLength(32);
  });

  it("changes with the escrow or the milestone, and repeats for the same input", () => {
    expect(registryReceiptId(CONTRACT, 0).equals(registryReceiptId(CONTRACT, 0))).toBe(true);
    expect(registryReceiptId(CONTRACT, 0).equals(registryReceiptId(CONTRACT, 1))).toBe(false);
    expect(registryReceiptId(CONTRACT, 0).equals(registryReceiptId(account(), 0))).toBe(false);
  });

  it("hashes evidence text and URLs with SHA-256", () => {
    const url = "https://example.com/proof";
    expect(registryEvidenceHash(url).equals(createHash("sha256").update(url).digest())).toBe(true);
    expect(registryEvidenceHash("a").equals(registryEvidenceHash("b"))).toBe(false);
    expect(registryEvidenceHash("")).toHaveLength(32);
  });
});

const record = (over: Partial<RegistryRecord> = {}): RegistryRecord => ({
  kind: "receipt",
  campaignSlug: "campaign-one",
  spotId: "spot-1",
  creator: account(),
  sponsor: account(),
  escrowContract: CONTRACT,
  milestoneIndex: 0,
  amountUsdc: "120.5",
  evidence: "https://example.com/proof",
  ...over,
});

describe("buildRecordArgs", () => {
  it("builds record_receipt with nine arguments", () => {
    const call = buildRecordArgs(record(), account());
    expect(call.method).toBe("record_receipt");
    expect(call.args).toHaveLength(9);
  });

  it("builds record_dispute with the refund flag last", () => {
    const refunded = buildRecordArgs(record({ kind: "dispute", refundedToSponsor: true }), account());
    expect(refunded.method).toBe("record_dispute");
    expect(refunded.args).toHaveLength(10);
    expect(scValToNative(refunded.args[9]!)).toBe(true);
    expect(scValToNative(buildRecordArgs(record({ kind: "dispute" }), account()).args[9]!)).toBe(false);
  });

  it("sends the amount in stroops and the hashes as 32 bytes", () => {
    const { args } = buildRecordArgs(record(), account());
    expect(Buffer.from(scValToNative(args[1]!) as Uint8Array).equals(registryReceiptId(CONTRACT, 0))).toBe(true);
    expect(Buffer.from(scValToNative(args[8]!) as Uint8Array).equals(registryEvidenceHash("https://example.com/proof"))).toBe(true);
    expect(scValToNative(args[7]!)).toBe(1_205_000_000n);
  });
});

describe("recordInRegistry never throws", () => {
  it("does nothing when the contract or the key is missing", async () => {
    expect(await recordInRegistry(record(), { contractId: null, secret: Keypair.random().secret() })).toEqual({ recorded: false, reason: "not_configured" });
    expect(await recordInRegistry(record(), { contractId: CONTRACT, secret: null })).toEqual({ recorded: false, reason: "not_configured" });
  });

  it("reports an unusable key or input instead of throwing", async () => {
    expect(await recordInRegistry(record(), { contractId: CONTRACT, secret: "not-a-secret" })).toEqual({ recorded: false, reason: "invalid_input" });
    expect(await recordInRegistry(record({ amountUsdc: "abc" }), { contractId: CONTRACT, secret: Keypair.random().secret() })).toEqual({ recorded: false, reason: "invalid_input" });
  });

  it("returns failed when the RPC call fails", async () => {
    const result = await recordInRegistry(record(), {
      contractId: CONTRACT,
      secret: Keypair.random().secret(),
      submit: async () => {
        throw new Error("rpc down");
      },
    });
    expect(result).toEqual({ recorded: false, reason: "failed" });
  });

  it("returns the hash and signs as the recorder key when it works", async () => {
    const key = Keypair.random();
    let seen = "";
    const result = await recordInRegistry(record(), {
      contractId: CONTRACT,
      secret: key.secret(),
      submit: async ({ signer, method }) => {
        seen = `${signer.publicKey()}:${method}`;
        return "abc123";
      },
    });
    expect(result).toEqual({ recorded: true, hash: "abc123" });
    expect(seen).toBe(`${key.publicKey()}:record_receipt`);
  });
});

describe("registry reads", () => {
  const address = account();
  const reader =
    (answers: Record<string, unknown>): RegistryReader =>
    async (_id, method) => {
      if (!(method in answers)) throw new Error("no answer");
      return answers[method];
    };

  it("reads the contract id from either variable and ignores a malformed one", () => {
    expect(getRegistryContractId()).toBeNull();
    process.env.NEXT_PUBLIC_WAYTERN_REGISTRY_CONTRACT_ID = CONTRACT;
    expect(getRegistryContractId()).toBe(CONTRACT);
    process.env.WAYTERN_REGISTRY_CONTRACT_ID = "C" + "A".repeat(55);
    expect(getRegistryContractId()).toBe("C" + "A".repeat(55));
    process.env.WAYTERN_REGISTRY_CONTRACT_ID = "oops";
    expect(getRegistryContractId()).toBe(CONTRACT);
  });

  it("falls back to configured: false without throwing when no contract is set", async () => {
    const read: RegistryReader = async () => {
      throw new Error("must not be called");
    };
    expect(await getCreatorStats(address, { read })).toEqual({ configured: false });
    expect(await getSponsorStats(address, { read })).toEqual({ configured: false });
    expect(await getTotalReceipts({ read })).toEqual({ configured: false });
    const reputation = await getRegistryReputation(address, { read });
    expect(reputation).toMatchObject({ configured: false, available: false, badges: [], contractId: null });
  });

  it("parses stats and total receipts from the contract", async () => {
    const read = reader({
      get_creator_stats: { completed_milestones: 3, disputed_milestones: 0, total_usdc_earned: 3_000_000_000n },
      get_sponsor_stats: { sponsored_milestones: 1, disputed_milestones: 0, total_usdc_sponsored: 500_000_000n, total_usdc_refunded: 0n },
      total_receipts: 7n,
    });
    expect(await getCreatorStats(address, { read, contractId: CONTRACT })).toEqual({
      configured: true,
      ok: true,
      value: { completedMilestones: 3, disputedMilestones: 0, totalUsdcEarned: 3_000_000_000n },
    });
    expect(await getTotalReceipts({ read, contractId: CONTRACT })).toEqual({ configured: true, ok: true, value: 7 });
    const reputation = await getRegistryReputation(address, { read, contractId: CONTRACT });
    expect(reputation.available).toBe(true);
    expect(reputation.creator).toEqual({ completedMilestones: 3, disputedMilestones: 0, totalUsdc: "300" });
    expect(reputation.sponsor?.totalUsdc).toBe("50");
    expect(reputation.badges).toEqual(["verified_creator", "zero_disputes", "proven_track_record", "verified_sponsor"]);
    expect(reputation.explorerUrl).toContain(CONTRACT);
  });

  it("is unavailable, not an error, when the RPC fails", async () => {
    const read: RegistryReader = async () => {
      throw new Error("rpc down");
    };
    expect(await getCreatorStats(address, { read, contractId: CONTRACT })).toEqual({ configured: true, ok: false });
    const reputation = await getRegistryReputation(address, { read, contractId: CONTRACT });
    expect(reputation).toMatchObject({ configured: true, available: false, badges: [], creator: null });
  });

  it("gives up on a slow RPC instead of blocking the page", async () => {
    const read: RegistryReader = () => new Promise(() => undefined);
    const started = Date.now();
    expect(await getTotalReceipts({ read, contractId: CONTRACT, timeoutMs: 30 })).toEqual({ configured: true, ok: false });
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("treats a malformed answer or address as unavailable", async () => {
    const bad = reader({ get_creator_stats: { completed_milestones: "x" } });
    expect(await getCreatorStats(address, { read: bad, contractId: CONTRACT })).toEqual({ configured: true, ok: false });
    const ok = reader({ get_creator_stats: {} });
    expect(await getCreatorStats("not-an-address", { read: ok, contractId: CONTRACT })).toEqual({ configured: true, ok: false });
  });

  it("caches a read for a minute, then reads again", async () => {
    let calls = 0;
    const read: RegistryReader = async () => {
      calls += 1;
      return 4n;
    };
    await getTotalReceipts({ read, contractId: CONTRACT, now: 1_000 });
    await getTotalReceipts({ read, contractId: CONTRACT, now: 30_000 });
    expect(calls).toBe(1);
    await getTotalReceipts({ read, contractId: CONTRACT, now: 62_000 });
    expect(calls).toBe(2);
  });

  it("does not cache a failure", async () => {
    let calls = 0;
    const read: RegistryReader = async () => {
      calls += 1;
      throw new Error("down");
    };
    await getTotalReceipts({ read, contractId: CONTRACT });
    await getTotalReceipts({ read, contractId: CONTRACT });
    expect(calls).toBe(2);
  });

  it("parses the contract struct shapes strictly", () => {
    expect(parseCreatorStats({ completed_milestones: 1, disputed_milestones: 2, total_usdc_earned: 5n })).toEqual({ completedMilestones: 1, disputedMilestones: 2, totalUsdcEarned: 5n });
    expect(parseSponsorStats({ sponsored_milestones: 1, disputed_milestones: 0, total_usdc_sponsored: 9n, total_usdc_refunded: 2n }).totalUsdcRefunded).toBe(2n);
    expect(() => parseCreatorStats(null)).toThrow();
    expect(() => parseSponsorStats({ sponsored_milestones: -1 })).toThrow();
  });
});
