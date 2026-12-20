import { isDisplayableImage } from "@/lib/image-url";

/**
 * Recommended campaign banner. The desktop campaign header is about 1120 by 358,
 * which is 25:8. 1600 by 512 keeps that same shape at a sharp upload size.
 * The phone header is taller, so the same image is cropped from the left and center.
 */
export const CAMPAIGN_BANNER_WIDTH = 1600;
export const CAMPAIGN_BANNER_HEIGHT = 512;
export const CAMPAIGN_BANNER_RATIO = "25:8";
export const CAMPAIGN_BANNER_ASPECT = CAMPAIGN_BANNER_WIDTH / CAMPAIGN_BANNER_HEIGHT;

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
