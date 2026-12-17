import { describe, expect, it } from "vitest";
import { buildLandingCampaigns, filterLanding, LANDING_EXAMPLES } from "@/lib/landing-examples";

const real = (over: Partial<Parameters<typeof buildLandingCampaigns>[0][number]> = {}) => ({
  id: "r1",
  slug: "real-trip",
  eventName: "Real hackathon",
  builderName: "Ana",
  location: "Lima",
  isExample: false,
  deadline: "2026-12-31T23:59:00.000Z",
  progress: { raised: "100.00", total: "300.00" },
  spots: [{ name: "Flight" }],
  ...over,
});

describe("landing examples", () => {
  it("has two individual and two community examples, all labeled", () => {
    expect(LANDING_EXAMPLES.filter((c) => c.kind === "individual")).toHaveLength(2);
    expect(LANDING_EXAMPLES.filter((c) => c.kind === "community")).toHaveLength(2);
    expect(LANDING_EXAMPLES.every((c) => c.isExample && c.href === null)).toBe(true);
    expect(JSON.stringify(LANDING_EXAMPLES)).not.toMatch(/cartago/i);
    expect(JSON.stringify(LANDING_EXAMPLES)).not.toContain("\u2014");
  });

  it("lists real campaigns first as individual and drops seeded examples", () => {
    const cards = buildLandingCampaigns([real(), real({ id: "seed", isExample: true, eventName: "Example hackathon in Cartago" })]);
    expect(cards[0]).toMatchObject({ id: "r1", kind: "individual", href: "/c/real-trip", raised: 100, total: 300, closes: "Dec 31" });
    expect(cards.find((c) => c.id === "seed")).toBeUndefined();
    expect(cards).toHaveLength(1 + LANDING_EXAMPLES.length);
  });

  it("filters by kind", () => {
    const cards = buildLandingCampaigns([]);
    expect(filterLanding(cards, "community").every((c) => c.kind === "community")).toBe(true);
    expect(filterLanding(cards, "all")).toHaveLength(4);
  });
});
