/**
 * Image values the app accepts: an http(s) URL, or an uploaded image encoded as a data URL.
 * Data URLs are limited to four raster formats and to a decoded size cap, so a field can never carry
 * arbitrary content. SVG is never accepted: it is a document that can carry scripts and external references.
 */
export const MAX_IMAGE_BYTES = 500 * 1024;
/** Base64 grows the payload by 4/3, plus the "data:image/...;base64," prefix. */
export const MAX_IMAGE_FIELD_LENGTH = Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 64;
export const IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

const DATA_IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/;

export function isDataUrl(value: string): boolean {
  return value.trim().toLowerCase().startsWith("data:");
}

/** True for a well formed data:image/(png|jpeg|webp|gif);base64 URL whose decoded size is within the cap. */
export function isSafeDataImage(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length > MAX_IMAGE_FIELD_LENGTH) return false;
  const match = DATA_IMAGE.exec(trimmed);
  if (!match) return false;
  const payload = match[2]!;
  if (payload.length % 4 !== 0) return false;
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  const bytes = (payload.length / 4) * 3 - padding;
  return bytes > 0 && bytes <= MAX_IMAGE_BYTES;
}

/** True for an SVG data URL or a link whose path ends in .svg. Both are refused. */
export function isSvgImage(value: string): boolean {
  const trimmed = value.trim();
  if (/^data:image\/svg/i.test(trimmed)) return true;
  try {
    return new URL(trimmed).pathname.toLowerCase().endsWith(".svg");
  } catch {
    return /\.svg(\?|#|$)/i.test(trimmed);
  }
}

/** True when an image value can be drawn: a safe data image or an https URL that is not an SVG. */
export function isDisplayableImage(value: string): boolean {
  const trimmed = value.trim();
  if (isSvgImage(trimmed)) return false;
  if (isSafeDataImage(trimmed)) return true;
  try {
    return new URL(trimmed).protocol === "https:";
  } catch {
    return false;
  }
}
