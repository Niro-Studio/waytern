import { Keypair } from "@stellar/stellar-sdk";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { PATCH as patchRoute } from "@/app/api/campaigns/[slug]/route";
import { campaigns, spots } from "@/lib/db/schema";
import { createCampaign, parseCreateCampaign } from "@/lib/domain/campaigns";
import { createOwnershipChallenge } from "@/lib/domain/ownership";
import { getProfile, parseProfile, upsertProfile } from "@/lib/domain/profiles";
import { loadCampaign } from "@/lib/domain/queries";
import { createSessionToken, SESSION_COOKIE } from "@/lib/domain/session";
import { parseProofTypes, serializeProofTypes, toggleProofType } from "@/lib/categories";
import { duplicateAt, firstGenericIssue, type GenericDraft, type MilestoneDraft } from "@/lib/create-draft";
import { socialLinks } from "@/lib/profile-links";
import { APP } from "@/lib/i18n-app";
import { localizeError } from "@/lib/i18n-errors";
import { account, db, makeCampaign, zeroProbe } from "./helpers";

const COVER = "https://example.com/cover.png";

function communityBody(address: string, patch: Record<string, unknown> = {}) {
  const proof = createOwnershipChallenge(address);
  return {
    builderName: "Test builder",
    builderAddress: address,
    campaignType: "community",
    category: "environment",
    title: "River cleanup",
    purpose: "Automated test campaign. Not a real project.",
    coverUrl: COVER,
    spots: [
      { name: "Equipment", priceUsdc: "100", releaseCondition: "Receipts shared", proofTypes: ["document", "photo"] },
      { name: "First day", priceUsdc: "50", releaseCondition: "Photo of the crew", proofType: "photo" },
    ],
    ownership: { message: proof.message, token: proof.token, signature: "c2lnbmF0dXJl" },
    ...patch,
  };
}

async function makeCommunity(address: string, patch: Record<string, unknown> = {}) {
  const { input } = parseCreateCampaign(communityBody(address, patch));
  return createCampaign(db, input, { network: "testnet" });
}

function patch(slug: string, address: string, body: unknown) {
  return patchRoute(
    new Request("http://localhost/x", {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE}=${createSessionToken(address)}` },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ slug }) },
  );
}

describe("proof types: several at once", () => {
  it("parses, orders and serializes a selection", () => {
    expect(serializeProofTypes(["photo", "link", "photo"])).toBe("link,photo");
    expect(serializeProofTypes([])).toBeNull();
    expect(parseProofTypes("document,link")).toEqual(["link", "document"]);
    expect(parseProofTypes("bogus,photo")).toEqual(["photo"]);
    expect(parseProofTypes(null)).toEqual([]);
  });

  it("toggles types and keeps at least one selected", () => {
    expect(toggleProofType(["link"], "photo")).toEqual(["link", "photo"]);
    expect(toggleProofType(["link", "photo"], "link")).toEqual(["photo"]);
    expect(toggleProofType(["photo"], "photo")).toEqual(["photo"]);
    expect(toggleProofType([], "document")).toEqual(["document"]);
  });

  it("stores several proof types on a milestone and still accepts the old single value", async () => {
    const builder = account();
    const created = await makeCommunity(builder);
    const view = await loadCampaign(db, created.campaign.slug, zeroProbe);
    expect(view?.spots[0]?.proofType).toBe("photo,document");
    expect(view?.spots.map((spot) => spot.proofTypes)).toEqual([["photo", "document"], ["photo"]]);
  });

  it("requires at least one proof type on a community milestone", () => {
    const body = communityBody(account(), { spots: [{ name: "Equipment", priceUsdc: "100", releaseCondition: "Receipts shared", proofTypes: [] }] });
    expect(() => parseCreateCampaign(body)).toThrow();
  });

  it("changes the proof types when the campaign is edited", async () => {
    const builder = account();
    const created = await makeCommunity(builder);
    const response = await patch(created.campaign.slug, builder, {
      campaignType: "community",
      category: "environment",
      title: "River cleanup",
      purpose: "Automated test campaign. Not a real project.",
      coverUrl: COVER,
      spots: [{ name: "Equipment", priceUsdc: "100", releaseCondition: "Receipts shared", proofTypes: ["link", "photo", "document"] }],
    });
    expect(response.status).toBe(200);
    const view = await loadCampaign(db, created.campaign.slug, zeroProbe);
    expect(view?.spots[0]?.proofTypes).toEqual(["link", "photo", "document"]);
  });

  it("validates the draft with proofTypes", () => {
    const draft: GenericDraft = {
      builderName: "Ana", title: "River cleanup", purpose: "Clean the river with neighbours.",
      location: "", deadline: "", coverUrl: "",
      milestones: [{ name: "Equipment", priceUsdc: "100", releaseCondition: "Receipts shared", proofTypes: ["link", "photo"] }],
    };
    expect(firstGenericIssue(draft)).toBeNull();
    expect(firstGenericIssue({ ...draft, milestones: [{ ...draft.milestones[0]!, proofTypes: [] }] })?.field).toBe("ms-0-proof");
  });
});

describe("duplicate milestone", () => {
  const base: MilestoneDraft = { name: "Equipment", priceUsdc: "100", releaseCondition: "Receipts shared", proofTypes: ["link", "photo"] };

  it("inserts a numbered copy right below with the same amount, condition and proof types", () => {
    const list = duplicateAt([base, { ...base, name: "Other" }], 0);
    expect(list.map((item) => item.name)).toEqual(["Equipment", "Other", "Equipment #2"]);
    expect(list[2]).toMatchObject({ priceUsdc: "100", releaseCondition: "Receipts shared", proofTypes: ["link", "photo"] });
    expect(list[2]!.proofTypes).not.toBe(base.proofTypes);
  });

  it("stops at ten milestones", () => {
    const ten = Array.from({ length: 10 }, () => base);
    expect(duplicateAt(ten, 3)).toHaveLength(10);
    expect(duplicateAt(Array.from({ length: 9 }, () => base), 3)).toHaveLength(10);
  });
});

describe("cover image on edit", () => {
  const edit = (coverPatch: Record<string, unknown>) => ({
    campaignType: "community",
    category: "environment",
    title: "River cleanup",
    purpose: "Automated test campaign. Not a real project.",
    spots: [{ name: "Equipment", priceUsdc: "100", releaseCondition: "Receipts shared", proofTypes: ["link"] }],
    ...coverPatch,
  });

  it("keeps the current cover when a full edit does not mention it", async () => {
    const builder = account();
    const created = await makeCommunity(builder);
    expect((await patch(created.campaign.slug, builder, edit({}))).status).toBe(200);
    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, created.campaign.id));
    expect(row?.coverUrl).toBe(COVER);
  });

  it("keeps the cover of a trip campaign edited without one", async () => {
    const builder = account();
    const created = await makeCampaign(builder);
    await db.update(campaigns).set({ coverUrl: COVER }).where(eq(campaigns.id, created.campaign.id));
    const response = await patch(created.campaign.slug, builder, {
      builderName: "Edited builder",
      eventName: "Edited event for the cover test",
      eventUrl: "https://example.com/waytern-test-event",
      location: "Lisbon",
      purpose: "Edited automated test campaign. Not a real traveler and not a fundraising result.",
      budgetUsdc: "900",
      deadline: "2027-07-01T00:00:00.000Z",
      evidenceUrl: "https://example.com/waytern-test-acceptance",
      releaseCondition: "Release after the acceptance link is approved.",
      spots: [{ name: "Flight", covers: "Round trip", sponsorGets: "Logo", priceUsdc: "150" }],
    });
    expect(response.status).toBe(200);
    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, created.campaign.id));
    expect(row?.coverUrl).toBe(COVER);
  });

  it("replaces the cover when a new one is sent and clears it only when removed explicitly", async () => {
    const builder = account();
    const created = await makeCommunity(builder);
    const next = "https://example.com/new-cover.png";
    expect((await patch(created.campaign.slug, builder, edit({ coverUrl: next }))).status).toBe(200);
    expect((await db.select().from(campaigns).where(eq(campaigns.id, created.campaign.id)))[0]?.coverUrl).toBe(next);
    expect((await patch(created.campaign.slug, builder, edit({ coverUrl: null }))).status).toBe(200);
    expect((await db.select().from(campaigns).where(eq(campaigns.id, created.campaign.id)))[0]?.coverUrl).toBeNull();
  });

  it("keeps the cover while milestones are locked and only the description changes", async () => {
    const builder = account();
    const created = await makeCommunity(builder);
    const [first] = await db.select().from(spots).where(eq(spots.campaignId, created.campaign.id));
    await db.update(spots).set({ status: "funded" }).where(eq(spots.id, first!.id));
    expect((await patch(created.campaign.slug, builder, { purpose: "A longer description of the same project." })).status).toBe(200);
    expect((await db.select().from(campaigns).where(eq(campaigns.id, created.campaign.id)))[0]?.coverUrl).toBe(COVER);
  });
});

describe("rich profiles", () => {
  const base = { role: "individual", displayName: "Ana Rojas" };

  it("stores the story, story photo and every social link, and reads them back", async () => {
    const me = Keypair.random().publicKey();
    const input = parseProfile({
      ...base,
      bio: "I build robots with my neighbours. ".repeat(10).trim(),
      avatarUrl: "https://example.com/a.png",
      storyImageUrl: "https://example.com/story.jpg",
      websiteUrl: "https://ana.example.com",
      xHandle: "ana_builds",
      instagramHandle: "ana.builds",
      linkedinUrl: "https://www.linkedin.com/in/ana-rojas",
      githubHandle: "ana-rojas",
    });
    await upsertProfile(db, me, input);
    const saved = await getProfile(db, me);
    expect(saved).toMatchObject({
      storyImageUrl: "https://example.com/story.jpg",
      instagramHandle: "ana.builds",
      linkedinUrl: "https://www.linkedin.com/in/ana-rojas",
      githubHandle: "ana-rojas",
      xHandle: "ana_builds",
    });
    expect(saved?.bio?.length).toBeGreaterThan(280);
    expect(socialLinks(saved!).map((link) => link.key)).toEqual(["x", "instagram", "linkedin", "github", "website"]);
  });

  it("leaves the new columns null when they are blank, so older profiles still load", async () => {
    const me = Keypair.random().publicKey();
    await upsertProfile(db, me, parseProfile({ ...base, storyImageUrl: "", instagramHandle: "", linkedinUrl: " ", githubHandle: "" }));
    const saved = await getProfile(db, me);
    expect(saved).toMatchObject({ storyImageUrl: null, instagramHandle: null, linkedinUrl: null, githubHandle: null });
    expect(socialLinks(saved!)).toEqual([]);
  });

  it("accepts handles typed with @ or pasted as profile links", () => {
    const parsed = parseProfile({
      ...base,
      xHandle: "https://x.com/ana_builds",
      instagramHandle: "@ana.builds",
      githubHandle: "https://github.com/ana-rojas/",
      linkedinUrl: "linkedin.com/in/ana",
    });
    expect(parsed).toMatchObject({ xHandle: "ana_builds", instagramHandle: "ana.builds", githubHandle: "ana-rojas", linkedinUrl: "https://linkedin.com/in/ana" });
  });

  it.each([
    ["600+ character bio", { bio: "x".repeat(601) }],
    ["linkedin on another host", { linkedinUrl: "https://example.com/in/ana" }],
    ["http linkedin", { linkedinUrl: "http://linkedin.com/in/ana" }],
    ["instagram with symbols", { instagramHandle: "ana!!" }],
    ["github with symbols", { githubHandle: "ana_rojas" }],
    ["http story photo", { storyImageUrl: "http://example.com/s.jpg" }],
    ["svg story photo", { storyImageUrl: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" }],
  ])("rejects %s", (_name, patchValue) => {
    expect(() => parseProfile({ ...base, ...patchValue })).toThrow();
  });

  it("turns handles into https links that open the right profile", () => {
    const links = socialLinks({ websiteUrl: null, xHandle: "ana", instagramHandle: "a.b", linkedinUrl: null, githubHandle: "gh" });
    expect(links.map((link) => link.href)).toEqual(["https://x.com/ana", "https://instagram.com/a.b", "https://github.com/gh"]);
  });

  it("shows the creator on the campaign view so the page can link to their profile", async () => {
    const builder = account();
    const created = await makeCampaign(builder);
    await upsertProfile(db, builder, parseProfile({ ...base, bio: "A real person with a story.", xHandle: "ana" }));
    const view = await loadCampaign(db, created.campaign.slug, zeroProbe);
    expect(view?.builderHasProfile).toBe(true);
    expect(view?.builder).toMatchObject({ displayName: "Ana Rojas", bio: "A real person with a story." });
    expect(view?.builder?.links[0]?.href).toBe("https://x.com/ana");
    expect(view?.people[builder]?.displayName).toBe("Ana Rojas");
  });

  it("has Spanish text for the new messages and copy", () => {
    for (const message of [
      "The bio must be 600 characters or fewer.",
      "Enter a LinkedIn profile link, for example https://linkedin.com/in/your-name.",
      "Enter the GitHub username without @.",
      "Choose at least one type of proof.",
    ]) {
      expect(localizeError(message, "es")).not.toBe(message);
    }
    expect(APP.es.create.duplicateMilestone).toBe("Duplicar hito");
    expect(APP.es.desk.detailsMore).toBe("Ver detalles técnicos");
    for (const lang of ["en", "es"] as const) {
      const copy = JSON.stringify([APP[lang].create, APP[lang].desk, APP[lang].profile]);
      expect(copy).not.toContain("—");
      expect(copy).not.toMatch(/WayTern Labs/);
    }
  });
});
