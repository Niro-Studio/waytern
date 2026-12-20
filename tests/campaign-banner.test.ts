import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_BANNER_ASPECT,
  CAMPAIGN_BANNER_HEIGHT,
  CAMPAIGN_BANNER_RATIO,
  CAMPAIGN_BANNER_WIDTH,
  CAMPAIGN_GALLERY_HEIGHT,
  CAMPAIGN_GALLERY_RATIO,
  CAMPAIGN_GALLERY_WIDTH,
  campaignCoverSrc,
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
});
