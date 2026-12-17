import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { PATCH as patchRoute } from "@/app/api/campaigns/[slug]/route";
import { POST as cancelRoute } from "@/app/api/campaigns/[slug]/cancel/route";
import { campaigns, spots } from "@/lib/db/schema";
import { campaignLock, cancelCampaign, updateCampaign } from "@/lib/domain/campaign-edit";
import { reserveCampaign } from "@/lib/domain/fund-campaign";
import { listCampaignCards, loadAccount, loadCampaign } from "@/lib/domain/queries";
import { reserveSpot } from "@/lib/domain/reserve";
import { createSessionToken, SESSION_COOKIE } from "@/lib/domain/session";
import { account, db, errorCode, makeCampaign, zeroProbe } from "./helpers";

function request(method: string, address: string | null, body?: unknown) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (address) headers.cookie = `${SESSION_COOKIE}=${createSessionToken(address)}`;
  return new Request("http://localhost/x", { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}
const ctx = (slug: string) => ({ params: Promise.resolve({ slug }) });

const fullBody = (slug: string) => ({
  builderName: "Edited builder",
  eventName: `Edited event ${slug.slice(-4)}`,
  eventUrl: "https://example.com/waytern-test-event",
  location: "Lisbon",
  purpose: "Edited automated test campaign. Not a real traveler and not a fundraising result.",
  budgetUsdc: "900",
  deadline: "2027-07-01T00:00:00.000Z",
  evidenceUrl: "https://example.com/waytern-test-acceptance",
  releaseCondition: "Release after the acceptance link is approved.",
  spots: [{ name: "Flight", covers: "Round trip", sponsorGets: "Logo", priceUsdc: "150" }],
});

async function fund(spotId: string) {
  await db.update(spots).set({ status: "funded" }).where(eq(spots.id, spotId));
}

describe("edit campaign", () => {
  it("needs a session and the owner", async () => {
    const builder = account();
    const { campaign } = await makeCampaign(builder);
    expect((await patchRoute(request("PATCH", null, { purpose: "x".repeat(20) }), ctx(campaign.slug))).status).toBe(401);
    const stranger = await patchRoute(request("PATCH", account(), { purpose: "x".repeat(20) }), ctx(campaign.slug));
    expect(stranger.status).toBe(403);
    expect(await errorCode(() => updateCampaign(db, { slug: campaign.slug, address: account(), body: fullBody("abcd") }, zeroProbe))).toBe("FORBIDDEN");
    expect(await errorCode(() => updateCampaign(db, { slug: "nope", address: builder, body: {} }, zeroProbe))).toBe("NOT_FOUND");
  });

  it("lets the owner change everything while nothing is funded", async () => {
    const builder = account();
    const { campaign } = await makeCampaign(builder);
    const response = await patchRoute(request("PATCH", builder, fullBody(campaign.slug)), ctx(campaign.slug));
    expect(response.status).toBe(200);
    const view = await loadCampaign(db, campaign.slug, zeroProbe);
    expect(view?.builderName).toBe("Edited builder");
    expect(view?.location).toBe("Lisbon");
    expect(view?.spots).toHaveLength(1);
    expect(view?.spots[0]?.priceUsdc).toBe("150.00");
    expect(view?.budgetUsdc).toBe("900.00");
    expect(view?.builderAddress).toBe(builder);
  });

  it("with a funded milestone only four fields change", async () => {
    const builder = account();
    const { campaign, spots: rows } = await makeCampaign(builder);
    await fund(rows[0]!.id);
    expect((await campaignLock(db, campaign.id)).locked).toBe(true);

    const ok = await patchRoute(
      request("PATCH", builder, { purpose: "A new description that is long enough.", coverUrl: "https://example.com/c.png", eventUrl: "https://example.com/new", evidenceUrl: "https://example.com/proof" }),
      ctx(campaign.slug),
    );
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { locked: boolean }).locked).toBe(true);
    const view = await loadCampaign(db, campaign.slug, zeroProbe);
    expect(view?.purpose).toBe("A new description that is long enough.");
    expect(view?.eventUrl).toBe("https://example.com/new");

    for (const body of [{ budgetUsdc: "1" }, { deadline: "2027-08-01T00:00:00.000Z" }, { releaseCondition: "Anything" }, fullBody(campaign.slug)]) {
      const blocked = await patchRoute(request("PATCH", builder, body), ctx(campaign.slug));
      expect(blocked.status).toBe(409);
      expect(((await blocked.json()) as { error: { code: string } }).error.code).toBe("CAMPAIGN_LOCKED");
    }
    const after = await loadCampaign(db, campaign.slug, zeroProbe);
    expect(after?.spots).toHaveLength(2);
    expect(after?.spots[0]?.priceUsdc).toBe("100.00");
  });

  it("a pending reservation also locks the campaign", async () => {
    const builder = account();
    const { campaign, spots: rows } = await makeCampaign(builder);
    await reserveSpot(db, { spotId: rows[0]!.id, sponsorAddress: account() }, zeroProbe);
    expect((await campaignLock(db, campaign.id)).reason).toBe("pending");
    expect(await errorCode(() => cancelCampaign(db, { slug: campaign.slug, address: builder }, zeroProbe))).toBe("CAMPAIGN_LOCKED");
  });
});

describe("cancel campaign", () => {
  it("only the owner can, and only without funds", async () => {
    const builder = account();
    const { campaign } = await makeCampaign(builder);
    expect((await cancelRoute(request("POST", null), ctx(campaign.slug))).status).toBe(401);
    expect((await cancelRoute(request("POST", account()), ctx(campaign.slug))).status).toBe(403);
    const ok = await cancelRoute(request("POST", builder), ctx(campaign.slug));
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { status: string }).status).toBe("cancelled");
  });

  it("is blocked when a milestone is funded", async () => {
    const builder = account();
    const { campaign, spots: rows } = await makeCampaign(builder);
    await fund(rows[1]!.id);
    const blocked = await cancelRoute(request("POST", builder), ctx(campaign.slug));
    expect(blocked.status).toBe(409);
    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(row?.status).toBe("active");
  });

  it("hides the campaign from lists, refuses sponsors and any further edit", async () => {
    const builder = account();
    const { campaign, spots: rows } = await makeCampaign(builder);
    expect((await listCampaignCards(db)).some((card) => card.slug === campaign.slug)).toBe(true);
    await cancelCampaign(db, { slug: campaign.slug, address: builder }, zeroProbe);
    expect((await listCampaignCards(db)).some((card) => card.slug === campaign.slug)).toBe(false);

    const view = await loadCampaign(db, campaign.slug, zeroProbe);
    expect(view?.status).toBe("cancelled");
    expect(await errorCode(() => reserveSpot(db, { spotId: rows[0]!.id, sponsorAddress: account() }, zeroProbe))).toBe("CAMPAIGN_CANCELLED");
    expect(await errorCode(() => reserveCampaign(db, { slug: campaign.slug, sponsorAddress: account() }, zeroProbe))).toBe("CAMPAIGN_CANCELLED");
    expect(await errorCode(() => updateCampaign(db, { slug: campaign.slug, address: builder, body: { purpose: "A description that is long enough." } }, zeroProbe))).toBe("CAMPAIGN_CANCELLED");
    expect(await errorCode(() => cancelCampaign(db, { slug: campaign.slug, address: builder }, zeroProbe))).toBe("CAMPAIGN_CANCELLED");
  });

  it("the account shows it as cancelled and reports the lock", async () => {
    const builder = account();
    const first = await makeCampaign(builder);
    const second = await makeCampaign(builder);
    await fund(second.spots[0]!.id);
    await cancelCampaign(db, { slug: first.campaign.slug, address: builder }, zeroProbe);
    const data = await loadAccount(db, builder);
    expect(data.campaigns.find((item) => item.slug === first.campaign.slug)?.status).toBe("cancelled");
    expect(data.campaigns.find((item) => item.slug === second.campaign.slug)?.locked).toBe(true);
  });
});
