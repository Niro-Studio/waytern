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

import { SAFE_AREA, cellAt, cellRect, clampSlot, defaultLayout, gridFor, parseSurfaceLayout, resolveLayout, snapSlot } from "@/lib/sponsor-surface";
import { duplicateSpotAt, identicalFrom, numberedCopyName } from "@/lib/create-draft";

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

describe("studio photos and layout", () => {
  it("keeps every safe area inside the photo box", () => {
    for (const surface of SURFACES) {
      const area = SAFE_AREA[surface];
      expect(area.x).toBeGreaterThanOrEqual(0);
      expect(area.y).toBeGreaterThanOrEqual(0);
      expect(area.x + area.w).toBeLessThanOrEqual(100);
      expect(area.y + area.h).toBeLessThanOrEqual(100);
      expect(area.w).toBeGreaterThan(20);
      expect(area.h).toBeGreaterThan(18);
    }
  });

  it("falls back to the automatic grid when the layout is missing or the wrong length", () => {
    expect(resolveLayout(null, 3)).toEqual(defaultLayout(3));
    expect(parseSurfaceLayout([{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }], 3)).toBeNull();
    const custom = defaultLayout(2).map((cell, index) => ({ ...cell, x: cell.x + index * 0.01 }));
    expect(resolveLayout(custom, 2)).toHaveLength(2);
  });

  it("clamps slots inside the unit square and snaps toward the centre", () => {
    const clamped = clampSlot({ x: -0.2, y: 0.9, w: 0.05, h: 0.4 });
    expect(clamped.x).toBe(0);
    expect(clamped.w).toBeGreaterThanOrEqual(0.16);
    expect(clamped.y + clamped.h).toBeLessThanOrEqual(1);
    const snapped = snapSlot({ x: 0.39, y: 0.1, w: 0.2, h: 0.2 }, []);
    expect(Math.abs(snapped.slot.x + snapped.slot.w / 2 - 0.5)).toBeLessThan(0.001);
  });

  it("stores a custom layout and returns it from loadCampaign", async () => {
    const owner = account();
    const layout = [
      { x: 0.08, y: 0.1, w: 0.38, h: 0.34 },
      { x: 0.52, y: 0.48, w: 0.38, h: 0.34 },
    ];
    const { campaign } = await createCampaign(db, createCampaignSchema.parse(base(owner, { sponsorSurface: "laptop", surfaceLayout: layout })), { network: "testnet" });
    expect((await loadCampaign(db, campaign.slug, zeroProbe))?.surfaceLayout).toEqual(layout);
  });

  it("rejects a layout that does not match the spots or has no surface", () => {
    expect(createCampaignSchema.safeParse(base(account(), { sponsorSurface: "laptop", surfaceLayout: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }] })).success).toBe(false);
    expect(createCampaignSchema.safeParse(base(account(), { surfaceLayout: defaultLayout(2) })).success).toBe(false);
  });

  it("saves a new layout on edit while the campaign is unlocked", async () => {
    const owner = account();
    const { campaign } = await createCampaign(db, createCampaignSchema.parse(base(owner, { sponsorSurface: "laptop" })), { network: "testnet" });
    const layout = defaultLayout(2);
    const full = base(owner, { sponsorSurface: "laptop", surfaceLayout: layout, eventName: campaign.title });
    expect((await patchRoute(call(owner, full), ctx(campaign.slug))).status).toBe(200);
    expect((await loadCampaign(db, campaign.slug, zeroProbe))?.surfaceLayout).toEqual(layout);
  });
});

describe("identical spots", () => {
  it("numbers copies and can fill a set of identical travel spots", () => {
    expect(numberedCopyName("Flight", ["Flight"])).toBe("Flight #2");
    expect(numberedCopyName("Flight #2", ["Flight", "Flight #2"])).toBe("Flight #3");
    const spots = identicalFrom({ name: "Flight", priceUsdc: "100", covers: "Round trip", sponsorGets: "Logo" }, 4, 12);
    expect(spots).toHaveLength(4);
    expect(spots.map((spot) => spot.name)).toEqual(["Flight", "Flight #2", "Flight #3", "Flight #4"]);
    expect(duplicateSpotAt(spots, 0, 12).map((spot) => spot.name)).toEqual(["Flight", "Flight #2", "Flight #3", "Flight #4", "Flight #5"]);
  });
});
