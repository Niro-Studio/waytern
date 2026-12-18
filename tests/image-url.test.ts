import { describe, expect, it } from "vitest";
import { assertImageUrl } from "@/lib/http";
import { IMAGE_MIME_TYPES, MAX_IMAGE_BYTES, isDisplayableImage, isSafeDataImage, isSvgImage } from "@/lib/image-url";
import { profileSchema } from "@/lib/domain/profiles";

const png = (bytes: number) => `data:image/png;base64,${Buffer.alloc(bytes, 1).toString("base64")}`;

describe("image URLs", () => {
  it("accepts safe data images up to the size cap", () => {
    expect(isSafeDataImage(png(1000))).toBe(true);
    expect(isSafeDataImage(`data:image/gif;base64,${Buffer.alloc(100, 1).toString("base64")}`)).toBe(true);
    expect(isSafeDataImage(png(MAX_IMAGE_BYTES + 3))).toBe(false);
  });

  it("rejects other types, malformed payloads and scripts", () => {
    expect(isSafeDataImage("data:text/html;base64,PGgxPg==")).toBe(false);
    expect(isSafeDataImage("data:image/bmp;base64,R0lGOD==")).toBe(false);
    expect(isSafeDataImage("data:image/png;base64,@@@@")).toBe(false);
    expect(isSafeDataImage("data:image/png,rawtext")).toBe(false);
    expect(isSafeDataImage("javascript:alert(1)")).toBe(false);
  });

  it("assertImageUrl takes https links and data images only", () => {
    expect(assertImageUrl("https://example.com/a.png", "Cover image URL", "cover image")).toBe("https://example.com/a.png");
    expect(assertImageUrl(png(500), "Cover image URL", "cover image")).toContain("data:image/png");
    expect(() => assertImageUrl("data:text/html;base64,PGgxPg==", "Cover image URL", "cover image")).toThrow(/under 500 KB/);
    expect(() => assertImageUrl("ftp://example.com/a.png", "Cover image URL", "cover image")).toThrow();
  });

  it("rejects SVG as a data URL, an uploaded type or a link", () => {
    const svg = Buffer.from("<svg onload=alert(1)/>").toString("base64");
    expect(isSafeDataImage(`data:image/svg+xml;base64,${svg}`)).toBe(false);
    expect(isSvgImage(`data:image/svg+xml;base64,${svg}`)).toBe(true);
    expect(isSvgImage("https://example.com/logo.SVG?x=1")).toBe(true);
    expect(isSvgImage("https://example.com/logo.png")).toBe(false);
    expect(IMAGE_MIME_TYPES).not.toContain("image/svg+xml");
    expect(isDisplayableImage("https://example.com/logo.svg")).toBe(false);
    expect(isDisplayableImage(`data:image/svg+xml;base64,${svg}`)).toBe(false);
    expect(() => assertImageUrl(`data:image/svg+xml;base64,${svg}`, "Cover image URL", "cover image")).toThrow(/cannot be an SVG/);
    expect(() => assertImageUrl("https://example.com/logo.svg", "Cover image URL", "cover image")).toThrow(/cannot be an SVG/);
  });

  it("isDisplayableImage allows https and safe data images only", () => {
    expect(isDisplayableImage("https://example.com/a.png")).toBe(true);
    expect(isDisplayableImage("http://example.com/a.png")).toBe(false);
    expect(isDisplayableImage(png(10))).toBe(true);
  });

  it("the profile avatar accepts an uploaded image", () => {
    const ok = profileSchema.safeParse({ role: "individual", displayName: "Ana Perez", avatarUrl: png(2000) });
    expect(ok.success).toBe(true);
    const bad = profileSchema.safeParse({ role: "individual", displayName: "Ana Perez", avatarUrl: "data:text/html;base64,PGgxPg==" });
    expect(bad.success).toBe(false);
  });
});
