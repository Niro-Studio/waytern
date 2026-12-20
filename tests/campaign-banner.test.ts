import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  CAMPAIGN_BANNER_ASPECT,
  CAMPAIGN_BANNER_HEIGHT,
  CAMPAIGN_BANNER_RATIO,
  CAMPAIGN_BANNER_WIDTH,
  CAMPAIGN_CARD_MAX_COVER_CROP,
  CAMPAIGN_GALLERY_HEIGHT,
  CAMPAIGN_GALLERY_RATIO,
  CAMPAIGN_GALLERY_WIDTH,
  campaignCardCoverCrop,
  campaignCardImageFit,
  campaignCoverSrc,
  predominantRgb,
} from "@/lib/campaign-banner";
import { APP } from "@/lib/i18n-app";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

describe("campaign banner", () => {
  it("recommends a 16:9 size that matches the campaign card", () => {
    expect(CAMPAIGN_BANNER_WIDTH).toBe(1600);
    expect(CAMPAIGN_BANNER_HEIGHT).toBe(900);
    expect(CAMPAIGN_BANNER_RATIO).toBe("16:9");
    expect(CAMPAIGN_BANNER_ASPECT).toBeCloseTo(16 / 9);
    expect(CAMPAIGN_GALLERY_WIDTH).toBe(1200);
    expect(CAMPAIGN_GALLERY_HEIGHT).toBe(900);
    expect(CAMPAIGN_GALLERY_RATIO).toBe("4:3");
  });

  it("keeps a safe cover and falls back when the value cannot be drawn", () => {
    expect(campaignCoverSrc("https://example.com/banner.png")).toBe("https://example.com/banner.png");
    expect(campaignCoverSrc(PNG)).toBe(PNG);
    expect(campaignCoverSrc("  https://example.com/banner.png  ")).toBe("https://example.com/banner.png");
    expect(campaignCoverSrc(null)).toBeNull();
    expect(campaignCoverSrc("")).toBeNull();
    expect(campaignCoverSrc("http://example.com/banner.png")).toBeNull();
    expect(campaignCoverSrc("https://example.com/banner.svg")).toBeNull();
  });

  it("states the recommended pixels and ratio in English and Spanish", () => {
    for (const lang of ["en", "es"] as const) {
      const upload = APP[lang].upload;
      expect(upload.bannerSize).toContain("{w}");
      expect(upload.bannerSize).toContain("{h}");
      expect(upload.bannerSize).toContain("{ratio}");
      expect(upload.bannerHint.length).toBeGreaterThan(20);
      expect(upload.bannerPage.length).toBeGreaterThan(3);
      expect(upload.bannerPageMobile.length).toBeGreaterThan(3);
      expect(upload.bannerCard.length).toBeGreaterThan(3);
      expect(upload.bannerPreviewTitle.length).toBeGreaterThan(3);
      expect(APP[lang].media.galleryHint).toContain("{w}");
      expect(APP[lang].media.galleryHint).toContain("{h}");
      expect(APP[lang].media.galleryHint).toContain("{ratio}");
      expect(APP[lang].campaign.bannerAlt).toContain("{title}");
      expect(APP[lang].campaign.viewBanner.length).toBeGreaterThan(3);
      expect(APP[lang].campaign.closeBanner.length).toBeGreaterThan(3);
      expect(APP[lang].campaign.bannerDialog.length).toBeGreaterThan(3);
    }
    expect(APP.en.upload.bannerSize).toMatch(/Recommended size/);
    expect(APP.es.upload.bannerSize).toMatch(/Tamaño recomendado/);
    expect(APP.en.campaign.viewBanner).toBe("View banner");
    expect(APP.es.campaign.viewBanner).toBe("Ver banner");
  });

  it("fills landscape cards and keeps tall portraits complete", () => {
    expect(campaignCardImageFit(1200, 675)).toBe("cover");
    expect(campaignCardImageFit(1200, 802)).toBe("cover");
    expect(campaignCardImageFit(739, 415)).toBe("cover");
    expect(campaignCardImageFit(1600, 900)).toBe("cover");
    expect(campaignCardCoverCrop(1200, 802)).toBeLessThan(CAMPAIGN_CARD_MAX_COVER_CROP);
    expect(campaignCardImageFit(960, 1200)).toBe("contain");
    expect(campaignCardCoverCrop(960, 1200)).toBeGreaterThan(CAMPAIGN_CARD_MAX_COVER_CROP);
    expect(campaignCardImageFit(1080, 1350)).toBe("contain");
  });

  it("picks a predominant color from the image pixels", () => {
    const pixels = new Uint8ClampedArray([
      232, 72, 245, 255,
      228, 68, 240, 255,
      236, 80, 248, 255,
      20, 20, 20, 255,
    ]);
    const rgb = predominantRgb(pixels);
    expect(rgb).not.toBeNull();
    expect(rgb![0]).toBeGreaterThan(200);
    expect(rgb![2]).toBeGreaterThan(200);
    expect(rgb![1]).toBeLessThan(120);
  });

  it("fills the card image by default and keeps the full banner uncropped", () => {
    const landing = readFileSync("app/landing.css", "utf8");
    const ui = readFileSync("app/ui.css", "utf8");
    expect(landing).toMatch(/\.lp2-ct-cover \{[^}]*object-fit: cover/);
    expect(landing).toMatch(/\.lp2-ct-cover\[data-fit="contain"\] \{[^}]*object-fit: contain/);
    expect(ui).toMatch(/\.cp-banner-dialog img \{[^}]*object-fit: contain/);
  });
});
