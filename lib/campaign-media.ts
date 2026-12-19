import { AppError } from "@/lib/errors";
import { isSafeDataImage, isSvgImage, isDataUrl, MAX_IMAGE_FIELD_LENGTH } from "@/lib/image-url";

/**
 * Optional media on a campaign: a pitch video, a photo gallery and supporting documents.
 * Everything is validated on the server before it is stored and checked again before it is rendered.
 * SVG and HTML are never accepted: both can carry scripts.
 */
export const MAX_GALLERY_IMAGES = 6;
export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_LABEL = 80;
export const MAX_URL_LENGTH = 500;
/** Decoded size cap for an uploaded PDF. */
export const MAX_PDF_BYTES = 600 * 1024;
export const MAX_PDF_FIELD_LENGTH = Math.ceil((MAX_PDF_BYTES * 4) / 3) + 64;

export type Attachment = { label: string; url: string };
export type VideoInfo =
  | { kind: "embed"; provider: "youtube" | "vimeo" | "loom"; embedUrl: string; url: string }
  | { kind: "link"; url: string };

const UNSAFE_PATH = /\.(svg|svgz|html?|xhtml|xml|js|mjs|php|swf)$/i;
const DATA_PDF = /^data:application\/pdf;base64,([A-Za-z0-9+/]+={0,2})$/;

function httpsUrl(value: string): URL | null {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

/** Parses a pitch video link. YouTube, Vimeo and Loom become a privacy-friendly embed; any other https link stays a link. */
export function parseVideoUrl(value: string | null | undefined): VideoInfo | null {
  if (!value?.trim()) return null;
  const url = httpsUrl(value);
  if (!url) return null;
  const host = url.hostname.replace(/^www\./, "").replace(/^m\./, "").toLowerCase();
  const clean = url.toString();
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    let id = url.searchParams.get("v");
    const parts = url.pathname.split("/").filter(Boolean);
    if (!id && (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live")) id = parts[1] ?? null;
    if (id && /^[A-Za-z0-9_-]{6,15}$/.test(id)) return { kind: "embed", provider: "youtube", embedUrl: `https://www.youtube-nocookie.com/embed/${id}`, url: clean };
  } else if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0];
    if (id && /^[A-Za-z0-9_-]{6,15}$/.test(id)) return { kind: "embed", provider: "youtube", embedUrl: `https://www.youtube-nocookie.com/embed/${id}`, url: clean };
  } else if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = url.pathname.split("/").filter(Boolean).find((part) => /^\d{5,12}$/.test(part));
    if (id) return { kind: "embed", provider: "vimeo", embedUrl: `https://player.vimeo.com/video/${id}?dnt=1`, url: clean };
  } else if (host === "loom.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    const id = parts[0] === "share" || parts[0] === "embed" ? parts[1] : null;
    if (id && /^[a-f0-9]{16,40}$/i.test(id)) return { kind: "embed", provider: "loom", embedUrl: `https://www.loom.com/embed/${id}`, url: clean };
  }
  if (UNSAFE_PATH.test(url.pathname)) return null;
  return { kind: "link", url: clean };
}

/** Validates the pitch video field. Empty means "no video". */
export function assertVideoUrl(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value.trim() === "") return null;
  if (value.trim().length > MAX_URL_LENGTH) throw new AppError("INVALID_VIDEO", `The video link must be ${MAX_URL_LENGTH} characters or fewer.`, 400);
  const info = parseVideoUrl(value);
  if (!info) throw new AppError("INVALID_VIDEO", "The pitch video must be a secure https link (YouTube, Vimeo, Loom or another video page).", 400);
  return info.url;
}

/** Validates a list of gallery images: https links or small uploaded PNG, JPEG, WebP or GIF files. */
export function assertGallery(value: unknown): string[] {
  if (!Array.isArray(value)) throw new AppError("INVALID_GALLERY", "The photo gallery must be a list of images.", 400);
  if (value.length > MAX_GALLERY_IMAGES) throw new AppError("INVALID_GALLERY", `A campaign can have at most ${MAX_GALLERY_IMAGES} gallery photos.`, 400);
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || !item.trim()) throw new AppError("INVALID_GALLERY", "Each gallery photo must be a link or an uploaded image.", 400);
    const trimmed = item.trim();
    if (isSvgImage(trimmed)) throw new AppError("INVALID_GALLERY", "Gallery photos cannot be SVG. Use PNG, JPEG, WebP or GIF.", 400);
    if (isDataUrl(trimmed)) {
      if (!isSafeDataImage(trimmed)) throw new AppError("INVALID_GALLERY", "Each uploaded gallery photo must be a PNG, JPEG, WebP or GIF under 500 KB.", 400);
    } else {
      if (trimmed.length > MAX_URL_LENGTH) throw new AppError("INVALID_GALLERY", `A gallery link must be ${MAX_URL_LENGTH} characters or fewer.`, 400);
      if (!httpsUrl(trimmed)) throw new AppError("INVALID_GALLERY", "Gallery links must be secure https URLs.", 400);
    }
    seen.add(trimmed);
  }
  return [...seen];
}

/** True for a well formed data:application/pdf upload within the size cap whose bytes start with %PDF-. */
export function isSafeDataPdf(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length > MAX_PDF_FIELD_LENGTH) return false;
  const match = DATA_PDF.exec(trimmed);
  if (!match) return false;
  const payload = match[1]!;
  if (payload.length % 4 !== 0) return false;
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  const bytes = (payload.length / 4) * 3 - padding;
  if (bytes <= 0 || bytes > MAX_PDF_BYTES) return false;
  // atob exists in both Node and browsers, so this module is safe to import from client components.
  return atob(payload.slice(0, 8)).slice(0, 5) === "%PDF-";
}

/** Supporting documents: a label plus an https link, an uploaded PDF or an uploaded image. */
export function assertAttachments(value: unknown): Attachment[] {
  if (!Array.isArray(value)) throw new AppError("INVALID_ATTACHMENT", "Supporting documents must be a list.", 400);
  if (value.length > MAX_ATTACHMENTS) throw new AppError("INVALID_ATTACHMENT", `A campaign can have at most ${MAX_ATTACHMENTS} supporting documents.`, 400);
  return value.map((item) => {
    const raw = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    const label = typeof raw.label === "string" ? raw.label.trim() : "";
    const url = typeof raw.url === "string" ? raw.url.trim() : "";
    if (label.length < 2 || label.length > MAX_ATTACHMENT_LABEL) {
      throw new AppError("INVALID_ATTACHMENT", `Give each document a name of 2 to ${MAX_ATTACHMENT_LABEL} characters.`, 400);
    }
    if (isDataUrl(url)) {
      if (!isSafeDataPdf(url) && !isSafeDataImage(url)) {
        throw new AppError("INVALID_ATTACHMENT", "Uploaded documents must be a PDF under 600 KB or a PNG, JPEG, WebP or GIF image under 500 KB.", 400);
      }
      return { label, url };
    }
    const parsed = httpsUrl(url);
    if (!parsed || url.length > MAX_URL_LENGTH) {
      throw new AppError("INVALID_ATTACHMENT", "Document links must be secure https URLs.", 400);
    }
    if (UNSAFE_PATH.test(parsed.pathname)) {
      throw new AppError("INVALID_ATTACHMENT", "Links to SVG or HTML files are not accepted. Link to a PDF, an image or a page that is not a file download.", 400);
    }
    return { label, url: parsed.toString() };
  });
}

/** Coerces a stored value back to a safe list, dropping anything that no longer validates. Used when rendering. */
export function safeGallery(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && (isDataUrl(item) ? isSafeDataImage(item) : !!httpsUrl(item) && !isSvgImage(item))).slice(0, MAX_GALLERY_IMAGES);
}

export function safeAttachments(value: unknown): Attachment[] {
  try {
    return assertAttachments(value);
  } catch {
    return [];
  }
}

export type AttachmentKind = "pdf" | "image" | "link";
export function attachmentKind(url: string): AttachmentKind {
  if (url.startsWith("data:application/pdf")) return "pdf";
  if (url.startsWith("data:image/")) return "image";
  try {
    const path = new URL(url).pathname.toLowerCase();
    if (path.endsWith(".pdf")) return "pdf";
    if (/\.(png|jpe?g|webp|gif)$/.test(path)) return "image";
  } catch {
    /* fall through */
  }
  return "link";
}

export const MAX_GALLERY_FIELD_LENGTH = MAX_IMAGE_FIELD_LENGTH;
