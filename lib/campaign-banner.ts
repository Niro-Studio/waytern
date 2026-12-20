import { isDisplayableImage } from "@/lib/image-url";

/**
 * Recommended campaign banner. The listing card shows the image at 16:9, and
 * View banner opens the complete file. 1600 by 900 fills the card cleanly.
 */
export const CAMPAIGN_BANNER_WIDTH = 1600;
export const CAMPAIGN_BANNER_HEIGHT = 900;
export const CAMPAIGN_BANNER_RATIO = "16:9";
export const CAMPAIGN_BANNER_ASPECT = CAMPAIGN_BANNER_WIDTH / CAMPAIGN_BANNER_HEIGHT;

/**
 * Fill the card when a centered crop would hide at most this share of the image.
 * Landscape covers near 16:9 stay filled. Tall portraits stay complete.
 */
export const CAMPAIGN_CARD_MAX_COVER_CROP = 0.28;

/** Gallery photos are shown at 4:3, or 16:9 when a campaign has a single photo. */
export const CAMPAIGN_GALLERY_WIDTH = 1200;
export const CAMPAIGN_GALLERY_HEIGHT = 900;
export const CAMPAIGN_GALLERY_RATIO = "4:3";

/** Returns a cover that is safe to draw, or null when the campaign should use the gradient fallback. */
export function campaignCoverSrc(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed && isDisplayableImage(trimmed) ? trimmed : null;
}

/** Share of the image a centered cover crop would hide inside a frame of `frameAspect`. */
export function campaignCardCoverCrop(width: number, height: number, frameAspect = CAMPAIGN_BANNER_ASPECT): number {
  if (!(width > 0) || !(height > 0) || !(frameAspect > 0)) return 0;
  const imageAspect = width / height;
  if (imageAspect > frameAspect) return 1 - frameAspect / imageAspect;
  return 1 - imageAspect / frameAspect;
}

/** Cover fills the card. Contain keeps a tall image complete inside the frame. */
export function campaignCardImageFit(width: number, height: number): "cover" | "contain" {
  return campaignCardCoverCrop(width, height) <= CAMPAIGN_CARD_MAX_COVER_CROP ? "cover" : "contain";
}

/**
 * Most frequent opaque color in RGBA pixels, grouped into coarse buckets and
 * averaged so the card background stays close to the image.
 */
export function predominantRgb(data: ArrayLike<number>): [number, number, number] | null {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < data.length; i += 4) {
    const alpha = data[i + 3] ?? 0;
    if (alpha < 128) continue;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.n += 1;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
    } else {
      buckets.set(key, { n: 1, r, g, b });
    }
  }
  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.n > best.n) best = bucket;
  }
  if (!best) return null;
  return [Math.round(best.r / best.n), Math.round(best.g / best.n), Math.round(best.b / best.n)];
}
