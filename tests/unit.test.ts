import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { getNetwork, networkPreset } from "@/lib/config";
import { campaignProgress } from "@/lib/domain/progress";
import { assertPositiveUsdc, escrowAmount, formatCents, formatUsdc, toCents, toStroops } from "@/lib/money";
import { assertAccountExists, assertUsdcSpendable } from "@/lib/stellar/accounts";
import { assertExactUsdcTransfer, assertInvokesContract, assertReleasePayout, findContractId, transfersFromHumanEvents } from "@/lib/stellar/verify";
import { assertSignedBy, invokedContractIds, parseTransaction, transactionHashHex } from "@/lib/stellar/xdr";
import { unsignedXdrFrom, trustlessRequest } from "@/lib/trustless/client";
import { trustlessRequestFor } from "@/lib/trustless/payloads";
import { buildEscrowRoles } from "@/lib/trustless/roles";
import { signedInvoke, syncErrorCode } from "@/tests/helpers";

const root = process.cwd();

describe("money", () => {
  it("keeps 7 decimal places", () => {
    expect(toStroops("100")).toBe(1_000_000_000n);
    expect(toStroops("100.5")).toBe(1_005_000_000n);
    expect(formatUsdc(1_005_000_000n)).toBe("100.5");
    expect(toCents("0.10") + toCents("0.20")).toBe(30n);
    expect(formatCents(toCents("0.10") + toCents("0.20"))).toBe("0.30");
    expect(escrowAmount(["0.10", "0.20"])).toBe("0.30");
  });

  it("rejects an empty, negative, or over-precise amount", () => {
    expect(syncErrorCode(() => toStroops("-1"))).toBe("INVALID_AMOUNT");
    expect(syncErrorCode(() => toStroops("1.12345678"))).toBe("INVALID_AMOUNT");
    expect(syncErrorCode(() => assertPositiveUsdc("0"))).toBe("INVALID_AMOUNT");
  });
});

describe("roles and network config", () => {
  it("lets one sponsor address be both approver and release signer", () => {
    const sponsor = Keypair.random().publicKey();
    const builder = Keypair.random().publicKey();
    const platform = Keypair.random().publicKey();
    const roles = buildEscrowRoles({
      sponsor,
      builder,
      platformAddress: platform,
      disputeResolverAddress: platform,
    });
    expect(roles.approver).toBe(sponsor);
    expect(roles.releaseSigner).toBe(sponsor);
    expect(roles.receiver).toBe(builder);
    expect(roles.serviceProvider).toBe(builder);
    expect(roles.disputeResolver).toBe(platform);
    expect(syncErrorCode(() =>
      buildEscrowRoles({ sponsor, builder: sponsor, platformAddress: platform, disputeResolverAddress: platform }),
    )).toBe("SAME_PARTY");
    expect(syncErrorCode(() =>
      buildEscrowRoles({ sponsor, builder, platformAddress: platform, disputeResolverAddress: sponsor }),
    )).toBe("DISPUTE_RESOLVER_CONFLICT");
  });

  it("selects testnet and mainnet only from the network map", () => {
    const testnet = networkPreset("testnet");
    const mainnet = networkPreset("mainnet");
    expect(testnet.passphrase).not.toBe(mainnet.passphrase);
    expect(testnet.usdcIssuer).not.toBe(mainnet.usdcIssuer);
    expect(testnet.usdcContractId).not.toBe(mainnet.usdcContractId);
    expect(testnet.trustlessWorkApiUrl).toContain("dev.api.trustlesswork.com");
    expect(mainnet.trustlessWorkApiUrl).toBe("https://api.trustlesswork.com");
    expect(mainnet.friendbotUrl).toBeNull();
    expect(getNetwork().name).toBe("testnet");
  });

  it("never enables friendbot on mainnet, even if the env var is set", () => {
    const previous = process.env.STELLAR_NETWORK;
    process.env.STELLAR_NETWORK = "mainnet";
    process.env.STELLAR_FRIENDBOT_URL = "https://friendbot.stellar.org";
    expect(getNetwork().friendbotUrl).toBeNull();
    expect(getNetwork().usdcIssuer).toBe(networkPreset("mainnet").usdcIssuer);
    process.env.STELLAR_NETWORK = previous;
    delete process.env.STELLAR_FRIENDBOT_URL;
  });

  it("does not hardcode network hosts outside the config map", () => {
    const needles = [
      "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
      "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
      "soroban-testnet.stellar.org",
      "horizon-testnet.stellar.org",
      "dev.api.trustlesswork.com",
      "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    ];
    const offenders: string[] = [];
    for (const file of walk(path.join(root, "lib")).concat(walk(path.join(root, "app")), walk(path.join(root, "components")), walk(path.join(root, "scripts")))) {
      if (file.endsWith(`${path.sep}lib${path.sep}config.ts`)) continue;
      const source = readFileSync(file, "utf8");
      if (needles.some((needle) => source.includes(needle))) offenders.push(path.relative(root, file));
    }
    expect(offenders).toEqual([]);
  });

  it("keeps the Stellar SDK inside lib/stellar, scripts, and tests", () => {
    const offenders: string[] = [];
    for (const file of walk(path.join(root, "lib")).concat(walk(path.join(root, "app")), walk(path.join(root, "components")))) {
      if (file.includes(`${path.sep}lib${path.sep}stellar${path.sep}`)) continue;
      const source = readFileSync(file, "utf8");
      if (source.includes("@stellar/stellar-sdk")) offenders.push(path.relative(root, file));
    }
    expect(offenders).toEqual([]);
  });
});

describe("account inspection", () => {
  const issuer = networkPreset("testnet").usdcIssuer;
  const empty = { exists: false, hasTrustline: false, balanceStroops: 0n, nativeStroops: 0n };

  it("distinguishes a missing account from a missing USDC trustline", () => {
    expect(syncErrorCode(() => assertUsdcSpendable(empty, 1n, issuer))).toBe("ACCOUNT_NOT_FOUND");
    expect(syncErrorCode(() => assertUsdcSpendable({ ...empty, exists: true }, 1n, issuer))).toBe("MISSING_USDC_TRUSTLINE");
    expect(syncErrorCode(() =>
      assertUsdcSpendable({ exists: true, hasTrustline: true, balanceStroops: 1n, nativeStroops: 1n }, 5n, issuer),
    )).toBe("INSUFFICIENT_USDC");
    expect(syncErrorCode(() => assertAccountExists({ exists: true, hasTrustline: false, balanceStroops: 0n, nativeStroops: 1n }))).toBe(
      "INSUFFICIENT_XLM",
    );
  });
});

describe("escrow payload and verification", () => {
  it("sends the configured USDC contract and the same sponsor as approver and release signer", () => {
    const network = networkPreset("testnet");
    const sponsor = Keypair.random().publicKey();
    const builder = Keypair.random().publicKey();
    const platform = Keypair.random().publicKey();
    const roles = buildEscrowRoles({
      sponsor,
      builder,
      platformAddress: platform,
      disputeResolverAddress: platform,
    });
    const request = trustlessRequestFor({
      action: "deploy",
      signer: sponsor,
      engagementId: "wt-test",
      title: "Flight",
      description: "Release after acceptance.",
      roles,
      amount: "100",
      platformFeePercent: 0,
      milestoneIndex: "0",
      network,
    });
    expect(request.path).toBe("/deployer/single-release");
    expect(request.body.trustline).toEqual({ address: network.usdcContractId, symbol: "USDC" });
    const bodyRoles = request.body.roles as { approver: string; releaseSigner: string; receiver: string };
    expect(bodyRoles.approver).toBe(sponsor);
    expect(bodyRoles.releaseSigner).toBe(sponsor);
    expect(bodyRoles.receiver).toBe(builder);
    expect(request.body.amount).toBe(100);
  });

  it("puts exactly 0.30 in the escrow payload for 0.10 + 0.20", () => {
    const network = networkPreset("testnet");
    const sponsor = Keypair.random().publicKey();
    const builder = Keypair.random().publicKey();
    const platform = Keypair.random().publicKey();
    const roles = buildEscrowRoles({
      sponsor,
      builder,
      platformAddress: platform,
      disputeResolverAddress: platform,
    });
    const request = trustlessRequestFor({
      action: "fund",
      signer: sponsor,
      engagementId: "wt-cents",
      title: "Flight",
      description: "Release after acceptance.",
      roles,
      amount: escrowAmount(["0.10", "0.20"]),
      platformFeePercent: 0,
      milestoneIndex: "0",
      contractId: "escrow",
      network,
    });
    expect(request.body.amount).toBe(0.3);
    expect(JSON.stringify(request.body)).toContain('"amount":0.3');
  });

  it("requires the exact fund transfer and a release payout no larger than the spot", () => {
    const token = networkPreset("testnet").usdcContractId;
    const from = "sponsor";
    const to = "escrow";
    const transfers = [{ tokenContractId: token, from, to, amount: 100n }];
    expect(() => assertExactUsdcTransfer(transfers, { tokenContractId: token, from, to, amount: 100n })).not.toThrow();
    expect(syncErrorCode(() => assertExactUsdcTransfer(transfers, { tokenContractId: token, from, to, amount: 99n }))).toBe(
      "TX_VERIFICATION_FAILED",
    );
    expect(assertReleasePayout([{ tokenContractId: token, from: to, to: "builder", amount: 99n }], {
      tokenContractId: token,
      to: "builder",
      maxAmount: 100n,
    })).toBe(99n);
    expect(syncErrorCode(() =>
      assertReleasePayout([{ tokenContractId: token, from: to, to: "builder", amount: 101n }], {
        tokenContractId: token,
        to: "builder",
        maxAmount: 100n,
      }),
    )).toBe("TX_VERIFICATION_FAILED");
    expect(syncErrorCode(() => assertInvokesContract(["other"], "escrow"))).toBe("TX_VERIFICATION_FAILED");
  });

  it("reads transfer events and contract ids", () => {
    const contract = networkPreset("testnet").usdcContractId;
    expect(transfersFromHumanEvents([{ contractId: contract, topics: ["transfer", "a", "b"], data: 7n }])).toEqual([
      { tokenContractId: contract, from: "a", to: "b", amount: 7n },
    ]);
    expect(findContractId({ nested: [contract] })).toBe(contract);
  });
});

describe("transaction signatures", () => {
  it("keeps the hash stable and rejects a signature from another network", () => {
    const signer = Keypair.random();
    const signed = signedInvoke(signer);
    const tx = parseTransaction(signed.xdr, networkPreset("testnet").passphrase);
    expect(transactionHashHex(tx)).toBe(signed.hash);
    expect(invokedContractIds(tx)).toContain(networkPreset("testnet").usdcContractId);
    expect(() => assertSignedBy(tx, signer.publicKey())).not.toThrow();
    const wrongNetwork = parseTransaction(signed.xdr, networkPreset("mainnet").passphrase);
    expect(syncErrorCode(() => assertSignedBy(wrongNetwork, signer.publicKey()))).toBe("SIGNATURE_NETWORK");
  });
});

describe("trustless client boundary", () => {
  it("reads either unsigned field and does not echo an API key", async () => {
    expect(unsignedXdrFrom({ unsignedTransaction: "A".repeat(24) })).toHaveLength(24);
    expect(syncErrorCode(() => unsignedXdrFrom({ status: "ERROR", message: "nope" }))).toBe("TRUSTLESS_WORK_ERROR");
    process.env.TRUSTLESS_WORK_API_KEY = "local-test-key";
    const original = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({ message: "rejected x-api-key local-test-key" }), { status: 401 });
    try {
      await expect(trustlessRequest("POST", "/deployer/single-release", {})).rejects.toThrow(/\[redacted\]/);
      await expect(trustlessRequest("POST", "/deployer/single-release", {})).rejects.not.toThrow(/local-test-key/);
    } finally {
      globalThis.fetch = original;
      delete process.env.TRUSTLESS_WORK_API_KEY;
    }
  });

  it("includes validation details in the error, still without the API key", async () => {
    process.env.TRUSTLESS_WORK_API_KEY = "local-test-key";
    const original = globalThis.fetch;
    const reply = (body: unknown) => async () => new Response(JSON.stringify(body), { status: 400 });
    try {
      globalThis.fetch = reply({ message: "Validation failed", errors: [{ field: "amount", message: "must be a number" }, "trustline.address is invalid"] });
      await expect(trustlessRequest("POST", "/deployer/single-release", {})).rejects.toThrow("Validation failed (amount: must be a number; trustline.address is invalid)");
      globalThis.fetch = reply({ message: ["amount must be a number", "roles should not be empty"], error: "Bad Request" });
      await expect(trustlessRequest("POST", "/deployer/single-release", {})).rejects.toThrow(/Bad Request \(amount must be a number; roles should not be empty\)/);
      globalThis.fetch = reply({ message: "Validation failed", issues: { milestones: ["required"] }, details: "key local-test-key leaked" });
      const error = await trustlessRequest("POST", "/deployer/single-release", {}).catch((caught: Error) => caught);
      expect((error as Error).message).toContain("milestones: required");
      expect((error as Error).message).not.toContain("local-test-key");
    } finally {
      globalThis.fetch = original;
      delete process.env.TRUSTLESS_WORK_API_KEY;
    }
  });

  it("keeps the API key out of client components", () => {
    const files = walk(path.join(root, "app")).concat(walk(path.join(root, "components")));
    const leaks = files.filter((file) => {
      const source = readFileSync(file, "utf8");
      if (!source.includes("use client")) return false;
      return source.includes("TRUSTLESS_WORK_API_KEY") || source.includes("lib/trustless/client") || source.includes("lib/db/client");
    });
    expect(leaks).toEqual([]);
  });

  it("says escrow is not configured when the Trustless Work key is absent", async () => {
    delete process.env.TRUSTLESS_WORK_API_KEY;
    await expect(trustlessRequest("POST", "/deployer/single-release", {})).rejects.toMatchObject({
      code: "TRUSTLESS_WORK_API_KEY_MISSING",
      status: 503,
      message: "Sponsoring isn't open on this preview yet. The testnet escrow isn't connected.",
    });
  });
});

describe("example seed", () => {
  it("labels one fictional campaign with three 100 USDC spots", () => {
    const seed = readFileSync(path.join(root, "scripts/seed.ts"), "utf8");
    expect(seed).toContain("example-cartago-hackathon");
    expect(seed).toContain("isExample: true");
    expect(seed).toContain('priceUsdc: "100"');
    expect(seed).toContain("not a real traveler");
    expect(seed).toContain("STELLAR_NETWORK");
  });
});

describe("progress", () => {
  it("counts only funded, approved, and disbursed spots", () => {
    const progress = campaignProgress([
      { status: "available", priceUsdc: "100" },
      { status: "pending", priceUsdc: "100" },
      { status: "funded", priceUsdc: "100" },
      { status: "disbursed", priceUsdc: "50" },
    ]);
    expect(progress.raised).toBe("150.00");
    expect(progress.total).toBe("350.00");
    expect(campaignProgress([
      { status: "funded", priceUsdc: "0.10" },
      { status: "funded", priceUsdc: "0.20" },
    ]).raised).toBe("0.30");
    expect(progress.available).toBe(1);
    expect(progress.totalSpots).toBe(4);
    expect(progress.fundedSpots).toBe(2);
  });
});

function walk(directory: string): string[] {
  if (!statSync(directory, { throwIfNoEntry: false })) return [];
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) files.push(full);
  }
  return files;
}
