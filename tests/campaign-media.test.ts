import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { campaigns, spots } from "@/lib/db/schema";
import { updateCampaign } from "@/lib/domain/campaign-edit";
import { loadCampaign } from "@/lib/domain/queries";
import {
  assertAttachments,
  assertGallery,
  assertVideoUrl,
  attachmentKind,
  isSafeDataPdf,
  parseVideoUrl,
  safeAttachments,
  safeGallery,
} from "@/lib/campaign-media";
import { purposeParagraphs } from "@/lib/present";
import { account, db, errorCode, makeCampaign, zeroProbe } from "./helpers";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const PDF = `data:application/pdf;base64,${Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF").toString("base64")}`;
const FAKE_PDF = `data:application/pdf;base64,${Buffer.from("<html><script>alert(1)</script></html>").toString("base64")}`;

describe("pitch video", () => {
  it("turns YouTube, Vimeo and Loom links into safe embeds", () => {
    expect(parseVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toMatchObject({ kind: "embed", provider: "youtube", embedUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" });
    expect(parseVideoUrl("https://youtu.be/dQw4w9WgXcQ")).toMatchObject({ kind: "embed", provider: "youtube" });
    expect(parseVideoUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toMatchObject({ kind: "embed", provider: "youtube" });
    expect(parseVideoUrl("https://vimeo.com/123456789")).toMatchObject({ kind: "embed", provider: "vimeo", embedUrl: "https://player.vimeo.com/video/123456789?dnt=1" });
    expect(parseVideoUrl("https://www.loom.com/share/0123456789abcdef0123456789abcdef")).toMatchObject({ kind: "embed", provider: "loom" });
  });

  it("shows other https video pages as a link and never embeds them", () => {
    expect(parseVideoUrl("https://videos.example.org/pitch")).toEqual({ kind: "link", url: "https://videos.example.org/pitch" });
    // A look-alike host is not YouTube.
    expect(parseVideoUrl("https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ")).toMatchObject({ kind: "link" });
  });

  it("rejects unsafe schemes and file types", () => {
    for (const bad of ["http://youtu.be/dQw4w9WgXcQ", "javascript:alert(1)", "data:text/html,<script>1</script>", "https://example.com/clip.html", "https://example.com/a.svg", "https://user:pass@example.com/v"]) {
      expect(parseVideoUrl(bad)).toBeNull();
    }
    expect(() => assertVideoUrl("javascript:alert(1)")).toThrow();
    expect(assertVideoUrl("   ")).toBeNull();
    expect(assertVideoUrl(null)).toBeNull();
  });
});

describe("gallery", () => {
  it("accepts https links and small raster uploads, and drops duplicates", () => {
    expect(assertGallery(["https://example.com/a.jpg", PNG, PNG])).toEqual(["https://example.com/a.jpg", PNG]);
  });

  it("refuses SVG, http, scripts and too many photos", () => {
    expect(() => assertGallery(["https://example.com/a.svg"])).toThrow();
    expect(() => assertGallery(["data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="])).toThrow();
    expect(() => assertGallery(["http://example.com/a.jpg"])).toThrow();
    expect(() => assertGallery(["javascript:alert(1)"])).toThrow();
    expect(() => assertGallery(Array.from({ length: 7 }, (_, i) => `https://example.com/${i}.jpg`))).toThrow();
  });

  it("filters stored values again before rendering", () => {
    expect(safeGallery(["https://example.com/a.jpg", "javascript:alert(1)", "https://example.com/x.svg", 5, PNG])).toEqual(["https://example.com/a.jpg", PNG]);
    expect(safeGallery(null)).toEqual([]);
  });
});

describe("supporting documents", () => {
  it("accepts labeled https links, a real PDF upload and an image upload", () => {
    const items = assertAttachments([
      { label: "Budget", url: "https://example.com/budget.pdf" },
      { label: "Quote", url: PDF },
      { label: "Photo", url: PNG },
    ]);
    expect(items.map((item) => attachmentKind(item.url))).toEqual(["pdf", "pdf", "image"]);
    expect(isSafeDataPdf(PDF)).toBe(true);
  });

  it("refuses HTML, SVG, fake PDFs, http links and bad labels", () => {
    const bad = [
      { label: "Page", url: "https://example.com/doc.html" },
      { label: "Vector", url: "https://example.com/doc.svg" },
      { label: "Vector", url: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" },
      { label: "Page", url: "data:text/html;base64,PGgxPmhpPC9oMT4=" },
      { label: "Fake", url: FAKE_PDF },
      { label: "Insecure", url: "http://example.com/doc.pdf" },
      { label: "Script", url: "javascript:alert(1)" },
      { label: "x", url: "https://example.com/doc.pdf" },
    ];
    for (const item of bad) expect(() => assertAttachments([item])).toThrow();
    expect(() => assertAttachments(Array.from({ length: 6 }, (_, i) => ({ label: `Doc ${i}`, url: "https://example.com/a.pdf" })))).toThrow();
    expect(safeAttachments([{ label: "Page", url: "https://example.com/doc.html" }])).toEqual([]);
  });
});

describe("story length", () => {
  it("shows every paragraph, without truncation", () => {
    const text = Array.from({ length: 8 }, (_, i) => `Paragraph ${i + 1} of the story.`).join("\n\n");
    expect(purposeParagraphs(text)).toHaveLength(8);
  });
});

const fullEdit = (slug: string, extra: Record<string, unknown> = {}) => ({
  builderName: "Edited builder",
  eventName: `Edited event ${slug.slice(-4)}`,
  eventUrl: "https://example.com/waytern-test-event",
  location: "Lisbon",
  purpose: `${"A long story paragraph for an automated test. ".repeat(40)}`.trim(),
  budgetUsdc: "900",
  deadline: "2027-07-01T00:00:00.000Z",
  evidenceUrl: "https://example.com/waytern-test-acceptance",
  releaseCondition: "Release after the acceptance link is approved.",
  spots: [{ name: "Flight", covers: "Round trip", sponsorGets: "Logo", priceUsdc: "150" }],
  ...extra,
});

describe("campaign media on edit", () => {
  const media = {
    videoUrl: "https://youtu.be/dQw4w9WgXcQ",
    galleryImages: ["https://example.com/one.jpg", PNG],
    attachments: [{ label: "Budget", url: "https://example.com/budget.pdf" }],
  };

  it("stores media and exposes it on the campaign view", async () => {
    const builder = account();
    const { campaign } = await makeCampaign(builder);
    await updateCampaign(db, { slug: campaign.slug, address: builder, body: fullEdit(campaign.slug, { ...media, coverUrl: "https://example.com/cover.jpg" }) }, zeroProbe);
    const view = await loadCampaign(db, campaign.slug, zeroProbe);
    expect(view?.videoUrl).toBe("https://youtu.be/dQw4w9WgXcQ");
    expect(view?.galleryImages).toHaveLength(2);
    expect(view?.attachments).toEqual(media.attachments);
    expect(view?.purpose.length).toBeGreaterThan(1500);
  });

  it("keeps existing media and the cover when the edit does not send them", async () => {
    const builder = account();
    const { campaign } = await makeCampaign(builder);
    await updateCampaign(db, { slug: campaign.slug, address: builder, body: fullEdit(campaign.slug, { ...media, coverUrl: "https://example.com/cover.jpg" }) }, zeroProbe);
    await updateCampaign(db, { slug: campaign.slug, address: builder, body: fullEdit(campaign.slug, { purpose: "Only the text changed in this edit of the campaign." }) }, zeroProbe);
    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(row?.videoUrl).toBe("https://youtu.be/dQw4w9WgXcQ");
    expect(row?.galleryImages).toHaveLength(2);
    expect(row?.attachments).toHaveLength(1);
    expect(row?.coverUrl).toBe("https://example.com/cover.jpg");
    expect(row?.purpose).toBe("Only the text changed in this edit of the campaign.");
  });

  it("removes media only when the edit explicitly clears it", async () => {
    const builder = account();
    const { campaign } = await makeCampaign(builder);
    await updateCampaign(db, { slug: campaign.slug, address: builder, body: fullEdit(campaign.slug, media) }, zeroProbe);
    await updateCampaign(db, { slug: campaign.slug, address: builder, body: fullEdit(campaign.slug, { videoUrl: null, galleryImages: [], attachments: [{ label: "Budget", url: "https://example.com/budget.pdf" }] }) }, zeroProbe);
    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(row?.videoUrl).toBeNull();
    expect(row?.galleryImages).toEqual([]);
    expect(row?.attachments).toHaveLength(1);
  });

  it("rejects unsafe media on edit and stores nothing", async () => {
    const builder = account();
    const { campaign } = await makeCampaign(builder);
    expect(await errorCode(() => updateCampaign(db, { slug: campaign.slug, address: builder, body: fullEdit(campaign.slug, { videoUrl: "javascript:alert(1)" }) }, zeroProbe))).toBe("INVALID_VIDEO");
    expect(await errorCode(() => updateCampaign(db, { slug: campaign.slug, address: builder, body: fullEdit(campaign.slug, { galleryImages: ["https://example.com/x.svg"] }) }, zeroProbe))).toBe("INVALID_GALLERY");
    expect(await errorCode(() => updateCampaign(db, { slug: campaign.slug, address: builder, body: fullEdit(campaign.slug, { attachments: [{ label: "Page", url: "https://example.com/p.html" }] }) }, zeroProbe))).toBe("INVALID_ATTACHMENT");
    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(row?.videoUrl).toBeNull();
  });

  it("still lets media change after a milestone is funded, and keeps the rest locked", async () => {
    const builder = account();
    const { campaign, spots: created } = await makeCampaign(builder);
    await db.update(spots).set({ status: "funded" }).where(eq(spots.id, created[0]!.id));
    await updateCampaign(db, { slug: campaign.slug, address: builder, body: { videoUrl: "https://vimeo.com/123456789", galleryImages: [PNG] } }, zeroProbe);
    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(row?.videoUrl).toBe("https://vimeo.com/123456789");
    expect(row?.galleryImages).toEqual([PNG]);
    expect(await errorCode(() => updateCampaign(db, { slug: campaign.slug, address: builder, body: { budgetUsdc: "1" } }, zeroProbe))).toBe("CAMPAIGN_LOCKED");
  });
});

describe("gallery layout", () => {
  it("lets photo buttons grow past the global 44px button height", () => {
    const css = readFileSync("app/ui.css", "utf8");
    const rule = css.match(/\.cs-gallery button \{[^}]+\}/)?.[0] ?? "";
    expect(rule).toContain("height: auto");
    expect(rule).toContain("min-height: 0");
    expect(css).toMatch(/\.cs-gallery img \{[^}]*aspect-ratio: 4 \/ 3/);
  });
});
