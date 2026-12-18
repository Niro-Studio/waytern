import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import { getDb } from "@/lib/db/client";
import { campaignFxSnapshots } from "@/lib/db/schema";
import { createCampaign, createCampaignSchema } from "@/lib/domain/campaigns";
import { getCampaignFxSnapshot } from "@/lib/domain/fx-snapshots";
import { fetchOraclePrices, REFLECTOR_CEX_CONTRACT } from "@/lib/stellar/reflector";

const ONE = 10n ** 14n;
const now = 1_700_000_000;
const oracle = () =>
  fetchOraclePrices(
    async (contract, symbol) => ({
      price: contract === REFLECTOR_CEX_CONTRACT ? ONE / 4n : symbol === "EUR" ? (ONE * 107n) / 100n : ONE / 5n,
      timestamp: BigInt(now),
    }),
    now,
  );

const input = (extra: Record<string, unknown> = {}) => ({
  campaignType: "community" as const,
  category: "impact_project" as const,
  builderName: "Test Builder",
  builderAddress: Keypair.random().publicKey(),
  title: "Fx snapshot campaign",
  purpose: "A campaign used to test the FX snapshot table.",
  spots: [{ name: "Laptops", priceUsdc: "100", releaseCondition: "Photos of delivery", proofType: "photo" as const }],
  ...extra,
});

describe("campaign FX snapshots", () => {
  const db = getDb();

  it("accepts only known budget currencies", () => {
    expect(createCampaignSchema.safeParse(input({ budgetCurrency: "EUR" })).success).toBe(true);
    expect(createCampaignSchema.safeParse(input({ budgetCurrency: "JPY" })).success).toBe(false);
  });

  it("stores a server-side snapshot for a non-USDC budget currency", async () => {
    const { campaign } = await createCampaign(db, input({ budgetCurrency: "EUR" }), { network: "testnet", readOracle: oracle });
    const snapshot = await getCampaignFxSnapshot(db, campaign.id);
    expect(snapshot).toMatchObject({ campaignId: campaign.id, currency: "EUR", network: "testnet", oracleTimestamp: now });
    expect(Number(snapshot?.rate)).toBeCloseTo(1.07, 10);
    expect(Number(snapshot?.twap)).toBeCloseTo(1.07, 10);
    expect(snapshot?.contractId).toMatch(/^C/);
  });

  it("stores nothing for USDC or when no currency is sent", async () => {
    for (const extra of [{ budgetCurrency: "USDC" }, {}]) {
      const { campaign } = await createCampaign(db, input(extra), { network: "testnet", readOracle: oracle });
      expect(await getCampaignFxSnapshot(db, campaign.id)).toBeNull();
    }
  });

  it("never fails creation when the oracle is down", async () => {
    const { campaign } = await createCampaign(db, input({ budgetCurrency: "BRL" }), {
      network: "testnet",
      readOracle: async () => {
        throw new Error("oracle down");
      },
    });
    expect(campaign.id).toBeTruthy();
    expect(await getCampaignFxSnapshot(db, campaign.id)).toBeNull();
  });

  it("cascades with the campaign", async () => {
    const { campaign } = await createCampaign(db, input({ budgetCurrency: "CAD" }), { network: "testnet", readOracle: oracle });
    const { campaigns } = await import("@/lib/db/schema");
    await db.delete(campaigns).where(eq(campaigns.id, campaign.id));
    expect(await db.select().from(campaignFxSnapshots).where(eq(campaignFxSnapshots.campaignId, campaign.id))).toHaveLength(0);
  });
});

describe("stale FX snapshots", () => {
  it("skips the snapshot when the feed is older than 15 minutes", async () => {
    const db = getDb();
    const stale = () =>
      fetchOraclePrices(async (contract) => ({ price: contract === REFLECTOR_CEX_CONTRACT ? ONE / 4n : ONE, timestamp: BigInt(now - 1000) }), now);
    const { campaign } = await createCampaign(db, input({ budgetCurrency: "EUR" }), { network: "testnet", readOracle: stale });
    expect(await getCampaignFxSnapshot(db, campaign.id)).toBeNull();
  });
});
