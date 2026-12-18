import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { PATCH as patchRoute } from "@/app/api/campaigns/[slug]/route";
import { campaigns, spots } from "@/lib/db/schema";
import { createCampaign, createCampaignSchema } from "@/lib/domain/campaigns";
import { loadCampaign } from "@/lib/domain/queries";
import { createSessionToken, SESSION_COOKIE } from "@/lib/domain/session";
import { surfacesFor, SURFACES, tiltFor } from "@/lib/sponsor-surface";
import { APP } from "@/lib/i18n-app";
import { account, db, zeroProbe } from "./helpers";

const base = (address: string, patch: Record<string, unknown> = {}) => ({
  builderName: "Test builder",
  builderAddress: address,
  eventName: `Surface event ${address.slice(1, 7)}`,
  eventUrl: "https://example.com/waytern-test-event",
  location: "Lisbon",
  purpose: "Automated test campaign. Not a real traveler and not a fundraising result.",
  budgetUsdc: "800",
  deadline: "2027-06-01T00:00:00.000Z",
  evidenceUrl: "https://example.com/waytern-test-acceptance",
  releaseCondition: "Release after the acceptance link is approved.",
  spots: [
    { name: "Flight", covers: "Round trip", sponsorGets: "Logo", priceUsdc: "100" },
    { name: "Lodging", covers: "4 nights", sponsorGets: "Thanks", priceUsdc: "100" },
  ],
  ...patch,
});

const community = (address: string, patch: Record<string, unknown> = {}) => ({
  campaignType: "community",
  category: "environment",
  builderName: "Test group",
  builderAddress: address,
  title: `Surface community ${address.slice(1, 7)}`,
  purpose: "Automated community test campaign. Not a fundraising result.",
  spots: [{ name: "Banner print", priceUsdc: "50", releaseCondition: "Show the printed banner", proofType: "photo" }],
  ...patch,
});

const call = (address: string, body: unknown) =>
  new Request("http://localhost/x", {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE}=${createSessionToken(address)}` },
    body: JSON.stringify(body),
  });
const ctx = (slug: string) => ({ params: Promise.resolve({ slug }) });

describe("sponsor surface on create", () => {
  it("stores a valid surface and returns it from loadCampaign", async () => {
    const owner = account();
    const { campaign } = await createCampaign(db, createCampaignSchema.parse(base(owner, { sponsorSurface: "suitcase" })), { network: "testnet" });
    expect(campaign.sponsorSurface).toBe("suitcase");
    expect((await loadCampaign(db, campaign.slug, zeroProbe))?.sponsorSurface).toBe("suitcase");
  });

  it("is optional and defaults to null", async () => {
    const { campaign } = await createCampaign(db, createCampaignSchema.parse(base(account())), { network: "testnet" });
    expect((await loadCampaign(db, campaign.slug, zeroProbe))?.sponsorSurface).toBeNull();
  });

  it("rejects unknown values and items that do not fit the campaign type", () => {
    expect(createCampaignSchema.safeParse(base(account(), { sponsorSurface: "spaceship" })).success).toBe(false);
    expect(createCampaignSchema.safeParse(base(account(), { sponsorSurface: "banner" })).success).toBe(false);
    expect(createCampaignSchema.safeParse(community(account(), { sponsorSurface: "jacket" })).success).toBe(false);
    expect(createCampaignSchema.safeParse(community(account(), { sponsorSurface: "banner" })).success).toBe(true);
  });

  it("offers the documented items per type", () => {
    expect(surfacesFor("individual")).toEqual(["laptop", "suitcase", "tshirt", "jacket"]);
    expect(surfacesFor("community")).toEqual(expect.arrayContaining(["banner", "lanyard", "tshirt", "laptop", "suitcase"]));
    expect(SURFACES).toHaveLength(6);
  });

  it("is guarded by a database check", async () => {
    const { campaign } = await createCampaign(db, createCampaignSchema.parse(base(account())), { network: "testnet" });
    await expect(db.update(campaigns).set({ sponsorSurface: "rocket" }).where(eq(campaigns.id, campaign.id))).rejects.toThrow();
  });
});

describe("sponsor surface on edit", () => {
  it("can be changed and removed while nothing is funded", async () => {
    const owner = account();
    const { campaign } = await createCampaign(db, createCampaignSchema.parse(base(owner, { sponsorSurface: "laptop" })), { network: "testnet" });
    expect((await patchRoute(call(owner, { sponsorSurface: "jacket" }), ctx(campaign.slug))).status).toBe(200);
    expect((await loadCampaign(db, campaign.slug, zeroProbe))?.sponsorSurface).toBe("jacket");
    const full = base(owner, { sponsorSurface: null, eventName: campaign.title });
    expect((await patchRoute(call(owner, full), ctx(campaign.slug))).status).toBe(200);
    expect((await loadCampaign(db, campaign.slug, zeroProbe))?.sponsorSurface).toBeNull();
  });

  it("rejects an invalid value on edit", async () => {
    const owner = account();
    const { campaign } = await createCampaign(db, createCampaignSchema.parse(base(owner)), { network: "testnet" });
    expect((await patchRoute(call(owner, { sponsorSurface: "banner" }), ctx(campaign.slug))).status).toBe(400);
    expect((await patchRoute(call(owner, { sponsorSurface: "nope" }), ctx(campaign.slug))).status).toBe(400);
  });

  it("is locked once a milestone is funded", async () => {
    const owner = account();
    const { campaign, spots: rows } = await createCampaign(db, createCampaignSchema.parse(base(owner, { sponsorSurface: "laptop" })), { network: "testnet" });
    await db.update(spots).set({ status: "funded" }).where(eq(spots.id, rows[0]!.id));
    const response = await patchRoute(call(owner, { sponsorSurface: "jacket" }), ctx(campaign.slug));
    expect(response.status).toBe(409);
    expect((await loadCampaign(db, campaign.slug, zeroProbe))?.sponsorSurface).toBe("laptop");
  });
});

describe("viewer helpers and copy", () => {
  it("gives every spot a stable tilt between -2 and 2 degrees", () => {
    for (const id of ["a", "b", "0b1c-22", "zzzz"]) {
      const tilt = tiltFor(id);
      expect(tilt).toBe(tiltFor(id));
      expect(Math.abs(tilt)).toBeLessThanOrEqual(2);
    }
  });

  it("has English and Spanish text for every surface", () => {
    for (const surface of SURFACES) {
      expect(APP.en.surface.names[surface]).toBeTruthy();
      expect(APP.es.surface.names[surface]).toBeTruthy();
      expect(APP.es.surface.hints[surface]).toBeTruthy();
    }
  });
});

import { cellAt, cellRect, gridFor } from "@/lib/sponsor-surface";

describe("sticker grid", () => {
  it("covers every count with a sane grid", () => {
    for (let n = 1; n <= 9; n += 1) {
      const g = gridFor(n);
      expect(g.cols * g.rows).toBeGreaterThanOrEqual(n);
    }
  });
  it("keeps cells inside the unit square and finds them by point", () => {
    for (const n of [1, 3, 4, 5, 8]) {
      for (let i = 0; i < n; i += 1) {
        const c = cellRect(i, n);
        expect(c.x).toBeGreaterThanOrEqual(0);
        expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.x + c.w).toBeLessThanOrEqual(1);
        expect(c.y + c.h).toBeLessThanOrEqual(1);
        expect(cellAt(c.x + c.w / 2, c.y + c.h / 2, n)).toBe(i);
      }
    }
    expect(cellAt(0.5, 0.5, 0)).toBeNull();
  });
});
