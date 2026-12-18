import { AppError } from "@/lib/errors";
import { isDataUrl, isSafeDataImage, isSvgImage } from "@/lib/image-url";

export function assertHttpUrl(value: string, label: string): string {
  const trimmed = value.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new AppError("INVALID_URL", `${label} must be an http(s) URL.`, 400);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new AppError("INVALID_URL", `${label} must start with http:// or https://.`, 400);
  }
  return trimmed;
}

/** An http(s) URL or an uploaded image (data URL). `noun` reads in the sentence, for example "cover image". */
export function assertImageUrl(value: string, urlLabel: string, noun: string): string {
  const trimmed = value.trim();
  if (isSvgImage(trimmed)) {
    throw new AppError("INVALID_IMAGE", `The ${noun} cannot be an SVG. Use a PNG, JPEG, WebP or GIF image under 500 KB.`, 400);
  }
  if (isDataUrl(trimmed)) {
    if (!isSafeDataImage(trimmed)) {
      throw new AppError("INVALID_IMAGE", `The ${noun} must be an https link or a PNG, JPEG, WebP or GIF image under 500 KB.`, 400);
    }
    return trimmed;
  }
  return assertHttpUrl(trimmed, urlLabel);
}
