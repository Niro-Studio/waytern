import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { spots, sponsorships } from "@/lib/db/schema";
import { loadAccount, loadCampaign } from "@/lib/domain/queries";
import { reserveSpot } from "@/lib/domain/reserve";
import { account, db, makeCampaign, zeroProbe } from "@/tests/helpers";

async function fundedSpot(builder: string, sponsor: string, price = "100") {
  const created = await makeCampaign(builder, price);
  const spot = created.spots[0]!;
  const reserved = await reserveSpot(db, { spotId: spot.id, sponsorAddress: sponsor }, zeroProbe);
  await db.update(sponsorships).set({ status: "funded" }).where(eq(sponsorships.id, reserved.sponsorship.id));
  await db.update(spots).set({ status: "funded" }).where(eq(spots.id, spot.id));
  return { created, spot, sponsorshipId: reserved.sponsorship.id };
}

describe("account: total sponsored and dispute history", () => {
  it("adds up what a sponsor has funded and leaves out refunded or pending spots", async () => {
    const sponsor = account();
    await fundedSpot(account(), sponsor, "100");
    await fundedSpot(account(), sponsor, "50.50");
    const pending = await makeCampaign(account(), "70");
    await reserveSpot(db, { spotId: pending.spots[0]!.id, sponsorAddress: sponsor }, zeroProbe);
    const data = await loadAccount(db, sponsor);
    expect(data.sponsorships).toHaveLength(3);
    expect(data.totalSponsoredUsdc).toBe("150.50");
  });

  it("lists an open dispute for both the sponsor and the creator, then its resolution", async () => {
    const builder = account();
    const sponsor = account();
    const { sponsorshipId, spot } = await fundedSpot(builder, sponsor);
    await db
      .update(sponsorships)
      .set({ disputedAt: new Date(), disputeReason: "No photos of the delivery" })
      .where(eq(sponsorships.id, sponsorshipId));

    for (const [wallet, role] of [[sponsor, "sponsor"], [builder, "creator"]] as const) {
      const data = await loadAccount(db, wallet);
      expect(data.disputes).toHaveLength(1);
      expect(data.disputes[0]).toMatchObject({ status: "open", role, disputeReason: "No photos of the delivery", priceUsdc: "100.00" });
    }
    expect((await loadAccount(db, account())).disputes).toHaveLength(0);

    await db
      .update(sponsorships)
      .set({ status: "refunded", resolution: "refund", resolvedAt: new Date() })
      .where(eq(sponsorships.id, sponsorshipId));
    await db.update(spots).set({ status: "available" }).where(eq(spots.id, spot.id));
    expect((await loadAccount(db, sponsor)).disputes[0]?.status).toBe("refunded");
    // A refunded sponsorship no longer counts as sponsored.
    expect((await loadAccount(db, sponsor)).totalSponsoredUsdc).toBe("0.00");
  });

  it("keeps a resolved dispute as history on the spot after it reopened", async () => {
    const { created, sponsorshipId, spot } = await fundedSpot(account(), account());
    await db
      .update(sponsorships)
      .set({ status: "refunded", resolution: "refund", resolvedAt: new Date(), disputedAt: new Date(), disputeReason: "Not delivered" })
      .where(eq(sponsorships.id, sponsorshipId));
    await db.update(spots).set({ status: "available" }).where(eq(spots.id, spot.id));
    const view = await loadCampaign(db, created.campaign.slug, zeroProbe);
    const reopened = view?.spots.find((item) => item.id === spot.id);
    expect(reopened?.status).toBe("available");
    expect(reopened?.sponsorship).toBeNull();
    expect(reopened?.pastResolutions).toMatchObject([{ resolution: "refund", disputeReason: "Not delivered" }]);
  });
});
