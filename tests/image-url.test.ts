import { describe, expect, it } from "vitest";
import { assertImageUrl } from "@/lib/http";
import { MAX_IMAGE_BYTES, isDisplayableImage, isSafeDataImage } from "@/lib/image-url";
import { profileSchema } from "@/lib/domain/profiles";

const png = (bytes: number) => `data:image/png;base64,${Buffer.alloc(bytes, 1).toString("base64")}`;

describe("image URLs", () => {
  it("accepts safe data images up to the size cap", () => {
    expect(isSafeDataImage(png(1000))).toBe(true);
    expect(isSafeDataImage(`data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`)).toBe(true);
    expect(isSafeDataImage(png(MAX_IMAGE_BYTES + 3))).toBe(false);
  });

  it("rejects other types, malformed payloads and scripts", () => {
    expect(isSafeDataImage("data:text/html;base64,PGgxPg==")).toBe(false);
    expect(isSafeDataImage("data:image/gif;base64,R0lGOD==")).toBe(false);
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
