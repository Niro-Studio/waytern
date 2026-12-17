import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { spots } from "@/lib/db/schema";
import { aggregateAnalytics, loadAnalytics, SPOT_STATES } from "@/lib/domain/analytics";
import { account, db, makeCampaign } from "./helpers";

const empty = { network: "testnet", campaigns: [], spots: [], sponsorAddresses: [], profileCount: 0, activity: [], escrowContracts: [] };

describe("analytics aggregation", () => {
  it("returns honest zeros with no data", () => {
    const result = aggregateAnalytics(empty);
    expect(result.kpis).toEqual({ raisedUsdc: "0.00", releasedUsdc: "0.00", activeCampaigns: 0, fundedSpots: 0, uniqueSponsors: 0, profiles: 0 });
    expect(result.byType).toEqual([]);
    expect(result.byCategory).toEqual([]);
    expect(result.activity).toEqual([]);
    expect(result.escrowContracts).toEqual([]);
    expect(result.funnel.map((row) => row.status)).toEqual([...SPOT_STATES]);
    expect(result.funnel.every((row) => row.count === 0)).toBe(true);
  });

  it("sums only funded, approved and disbursed spots of active campaigns", () => {
    const result = aggregateAnalytics({
      ...empty,
      campaigns: [
        { id: "a", campaignType: "individual", category: "travel_to_event", status: "active" },
        { id: "b", campaignType: "community", category: "environment", status: "active" },
        { id: "c", campaignType: "community", category: "environment", status: "cancelled" },
      ],
      spots: [
        { campaignId: "a", campaignType: "individual", category: "travel_to_event", status: "funded", priceUsdc: "100.50" },
        { campaignId: "a", campaignType: "individual", category: "travel_to_event", status: "available", priceUsdc: "40.00" },
        { campaignId: "b", campaignType: "community", category: "environment", status: "disbursed", priceUsdc: "200.25" },
        { campaignId: "b", campaignType: "community", category: "environment", status: "pending", priceUsdc: "10.00" },
        { campaignId: "c", campaignType: "community", category: "environment", status: "funded", priceUsdc: "999.00" },
      ],
      sponsorAddresses: ["G1", "G1", "G2"],
      profileCount: 3,
      escrowContracts: ["C1", "C1"],
    });
    expect(result.kpis.raisedUsdc).toBe("300.75");
    expect(result.kpis.releasedUsdc).toBe("200.25");
    expect(result.kpis.activeCampaigns).toBe(2);
    expect(result.kpis.fundedSpots).toBe(2);
    expect(result.kpis.uniqueSponsors).toBe(2);
    expect(result.kpis.profiles).toBe(3);
    expect(result.byType).toEqual([
      { key: "community", campaigns: 1, volumeUsdc: "200.25" },
      { key: "individual", campaigns: 1, volumeUsdc: "100.50" },
    ]);
    expect(result.byCategory.find((row) => row.key === "environment")).toEqual({ key: "environment", campaigns: 1, volumeUsdc: "200.25" });
    expect(Object.fromEntries(result.funnel.map((row) => [row.status, row.count]))).toEqual({ available: 1, pending: 1, funded: 1, approved: 0, disbursed: 1 });
    expect(result.escrowContracts).toEqual(["C1"]);
  });

  it("reads real rows from Postgres and reflects a funded spot", async () => {
    const before = await loadAnalytics(db, "testnet");
    const { spots: rows } = await makeCampaign(account(), "100");
    await db.update(spots).set({ status: "funded" }).where(eq(spots.id, rows[0]!.id));
    const after = await loadAnalytics(db, "testnet");
    expect(after.kpis.activeCampaigns).toBe(before.kpis.activeCampaigns + 1);
    expect(after.kpis.fundedSpots).toBe(before.kpis.fundedSpots + 1);
    expect(Number(after.kpis.raisedUsdc)).toBeCloseTo(Number(before.kpis.raisedUsdc) + 100, 2);
    expect(after.network).toBe("testnet");
  });
});
