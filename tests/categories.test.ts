import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { campaigns } from "@/lib/db/schema";
import { createCampaign, parseCreateCampaign } from "@/lib/domain/campaigns";
import { createOwnershipChallenge } from "@/lib/domain/ownership";
import { CATEGORIES_BY_TYPE, isTravel, typeOfCategory } from "@/lib/categories";
import { firstGenericIssue, type GenericDraft } from "@/lib/create-draft";
import { listToSearch, PAGE_SIZE, parseListQuery, queryCampaigns } from "@/lib/campaign-list";
import { LANDING_EXAMPLES } from "@/lib/landing-examples";
import { APP } from "@/lib/i18n-app";
import { DICT } from "@/lib/i18n";
import { ALL_CATEGORIES } from "@/lib/categories";
import { account, db } from "./helpers";

const shape = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(shape)
    : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]))
      : typeof value;

function otherBody(address: string, patch: Record<string, unknown> = {}) {
  const proof = createOwnershipChallenge(address);
  return {
    builderName: "Test builder",
    builderAddress: address,
    campaignType: "community",
    category: "environment",
    title: "River cleanup",
    purpose: "Automated test campaign. Not a real project.",
    spots: [
      { name: "Equipment", priceUsdc: "100", releaseCondition: "Receipts shared", proofType: "document" },
      { name: "First day", priceUsdc: "50", releaseCondition: "Photo of the crew", proofType: "photo" },
    ],
    ownership: { message: proof.message, token: proof.token, signature: "c2lnbmF0dXJl" },
    ...patch,
  };
}

describe("categories", () => {
  it("maps categories to types", () => {
    for (const [type, list] of Object.entries(CATEGORIES_BY_TYPE)) {
      for (const category of list) expect(typeOfCategory(category)).toBe(type);
    }
    expect(isTravel("travel_to_event")).toBe(true);
    expect(isTravel("education")).toBe(false);
  });

  it("has an Other category under both types, with labels, hints and starter milestones in EN and ES", () => {
    expect(CATEGORIES_BY_TYPE.individual).toContain("other_individual");
    expect(CATEGORIES_BY_TYPE.community).toContain("other_community");
    expect(typeOfCategory("other_individual")).toBe("individual");
    expect(typeOfCategory("other_community")).toBe("community");
    expect(DICT.en.common.categories.other_community).toBe("Other");
    expect(DICT.es.common.categories.other_community).toBe("Otros");
    for (const lang of ["en", "es"] as const) {
      for (const category of ALL_CATEGORIES) {
        if (category === "travel_to_event") continue;
        expect(DICT[lang].common.categories[category]).toBeTruthy();
        expect(APP[lang].create.categoryHints[category]).toBeTruthy();
        expect(APP[lang].presets[category].length).toBeGreaterThan(0);
      }
    }
  });

  it("stores an Other campaign under each type", async () => {
    for (const [campaignType, category] of [["individual", "other_individual"], ["community", "other_community"]] as const) {
      const { input } = parseCreateCampaign(otherBody(account(), { campaignType, category }));
      const { campaign } = await createCampaign(db, input, { network: "testnet" });
      const [row] = await db.select().from(campaigns).where(eq(campaigns.slug, campaign.slug));
      expect(row.category).toBe(category);
      expect(row.campaignType).toBe(campaignType);
    }
  });

  it("keeps a space between the plain and the accented part of split headings", () => {
    for (const lang of ["en", "es"] as const) {
      const d = DICT[lang];
      for (const part of [d.cases, d.how, d.featured, d.faq]) expect(part.titleA.endsWith(" ")).toBe(true);
      expect(d.cases.titleC.startsWith(" ")).toBe(true);
    }
  });

  it("accepts a non-travel campaign without event, route or dates", () => {
    const { input } = parseCreateCampaign(otherBody(account()));
    expect(input.category).toBe("environment");
  });

  it("rejects a non-travel milestone without condition or proof type", () => {
    const body = otherBody(account(), { spots: [{ name: "Equipment", priceUsdc: "100" }] });
    expect(() => parseCreateCampaign(body)).toThrow();
  });

  it("rejects a category that does not belong to the type", () => {
    expect(() => parseCreateCampaign(otherBody(account(), { campaignType: "individual" }))).toThrow();
  });

  it("stores a non-travel campaign with budget equal to the milestones and nullable event fields", async () => {
    const { input } = parseCreateCampaign(otherBody(account()));
    const { campaign: created } = await createCampaign(db, input, { network: "testnet" });
    const [row] = await db.select().from(campaigns).where(eq(campaigns.slug, created.slug));
    expect(row.campaignType).toBe("community");
    expect(row.category).toBe("environment");
    expect(row.title).toBe("River cleanup");
    expect(row.eventName).toBeNull();
    expect(row.deadline).toBeNull();
    expect(Number(row.budgetUsdc)).toBe(150);
  });

  it("validates the generic draft", () => {
    const draft: GenericDraft = {
      builderName: "Ana", title: "River cleanup", purpose: "Clean the river with neighbours.",
      location: "", deadline: "", coverUrl: "",
      milestones: [{ name: "Equipment", priceUsdc: "100", releaseCondition: "Receipts shared", proofTypes: ["document"] }],
    };
    expect(firstGenericIssue(draft)).toBeNull();
    expect(firstGenericIssue({ ...draft, title: "" })?.field).toBe("title");
    expect(firstGenericIssue({ ...draft, milestones: [] })?.field).toBe("milestones");
    expect(firstGenericIssue({ ...draft, milestones: [{ ...draft.milestones[0], proofTypes: [] }] })?.field).toBe("ms-0-proof");
  });
});

describe("campaign list", () => {
  it("parses the query safely", () => {
    expect(parseListQuery({ type: "nope", sort: "x", limit: "9999" })).toMatchObject({ type: null, sort: "closing", limit: 240 });
    expect(parseListQuery({ type: "individual", category: "environment" }).category).toBeNull();
    expect(listToSearch({ type: "community", sort: "newest" })).toBe("?type=community&sort=newest");
  });

  it("filters, searches and paginates", () => {
    const all = queryCampaigns(LANDING_EXAMPLES, parseListQuery({}));
    expect(all.items.length).toBeLessThanOrEqual(PAGE_SIZE);
    const community = queryCampaigns(LANDING_EXAMPLES, parseListQuery({ type: "community" }));
    expect(community.items.every((c) => c.kind === "community")).toBe(true);
    const none = queryCampaigns(LANDING_EXAMPLES, parseListQuery({ q: "zzzz-no-match" }));
    expect(none.items).toHaveLength(0);
  });
});

describe("app dictionary", () => {
  it("has the same shape in EN and ES and no Cartago or em dashes", () => {
    expect(shape(APP.es)).toEqual(shape(APP.en));
    for (const lang of ["en", "es"] as const) {
      const text = JSON.stringify(APP[lang]);
      expect(text).not.toMatch(/cartago/i);
      expect(text).not.toContain("\u2014");
    }
    expect(APP.en.create.typeCards.scholarship.badge).toBe("Coming soon");
    expect(APP.es.create.typeCards.scholarship.badge).toBe("Próximamente");
    expect(APP.en.create.typeCards.scholarship.title).toBe("Scholarship & grant programs");
    expect(APP.es.create.typeCards.scholarship.title).toBe("Programas de becas y grants");
  });
});
