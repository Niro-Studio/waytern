"use client";

import { useId, useRef, useState } from "react";
import { fill, useI18n } from "@/components/I18n";
import { CAMPAIGN_BANNER_HEIGHT, CAMPAIGN_BANNER_RATIO, CAMPAIGN_BANNER_WIDTH } from "@/lib/campaign-banner";
import { IMAGE_MIME_TYPES, isDisplayableImage } from "@/lib/image-url";

export type ImageKind = "cover" | "avatar" | "logo" | "gallery";

/** Longest edge after the resize, and the size the compressor aims for. The server cap is 500 KB. */
const MAX_EDGE: Record<ImageKind, number> = { cover: CAMPAIGN_BANNER_WIDTH, avatar: 512, logo: 512, gallery: 1400 };
const TARGET_BYTES = 250 * 1024;

const bytesOf = (dataUrl: string) => Math.round(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4);

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("decode"));
    image.src = url;
  });
}

/** Draws the image to a canvas no larger than `edge` and encodes it, lowering quality and then size until it fits. */
async function compress(source: CanvasImageSource, width: number, height: number, kind: ImageKind): Promise<string> {
  // Covers have no transparency to keep. Logos and photos try WebP first and fall back to PNG when WebP cannot be encoded.
  const flat = kind === "cover" || kind === "gallery";
  const formats = flat ? ["image/webp", "image/jpeg"] : ["image/webp", "image/png"];
  let scale = Math.min(1, MAX_EDGE[kind] / Math.max(width, height));
  let best: string | null = null;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas");
    if (flat) {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    for (const type of formats) {
      for (const quality of [0.88, 0.76, 0.62]) {
        const out = canvas.toDataURL(type, quality);
        if (!out.startsWith(`data:${type}`)) break; // the browser cannot encode this format
        if (!best || bytesOf(out) < bytesOf(best)) best = out;
        if (bytesOf(out) <= TARGET_BYTES) return out;
        if (type === "image/png") break; // PNG ignores quality, only a smaller canvas helps
      }
    }
    scale *= 0.8;
  }
  if (best && bytesOf(best) <= 480 * 1024) return best;
  throw new Error("size");
}

/** Turns a chosen file into a resized data URL. Only raster formats are accepted; SVG is refused. */
export async function fileToDataUrl(file: File, kind: ImageKind): Promise<string> {
  const type = file.type || "";
  if (!(IMAGE_MIME_TYPES as readonly string[]).includes(type) || /\.svg$/i.test(file.name)) throw new Error("type");
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      try {
        return await compress(bitmap, bitmap.width, bitmap.height, kind);
      } finally {
        bitmap.close();
      }
    } catch (caught) {
      if (caught instanceof Error && caught.message === "size") throw caught;
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    return await compress(image, image.naturalWidth, image.naturalHeight, kind);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function BannerGuide({ id }: { id: string }) {
  const { t } = useI18n();
  const u = t.upload;
  const vars = { w: CAMPAIGN_BANNER_WIDTH, h: CAMPAIGN_BANNER_HEIGHT, ratio: CAMPAIGN_BANNER_RATIO };
  return (
    <div className="imgf-guide" id={id}>
      <p className="imgf-guide-size">{fill(u.bannerSize, vars)}</p>
      <p className="imgf-guide-hint">{fill(u.bannerHint, vars)}</p>
    </div>
  );
}

function HeaderPreview({ src, mobile = false }: { src: string; mobile?: boolean }) {
  const { t } = useI18n();
  const u = t.upload;
  return (
    <div className={`imgf-frame page${mobile ? " mobile" : ""}`}>
      <img src={src} alt="" />
      <div className="imgf-frame-copy">
        <span>{u.bannerPreviewCategory}</span>
        <b>{u.bannerPreviewTitle}</b>
        <i>{u.bannerPreviewMeta}</i>
      </div>
    </div>
  );
}

function BannerFrames({ src }: { src: string }) {
  const { t } = useI18n();
  const u = t.upload;
  return (
    <div className="imgf-frames">
      <figure>
        <HeaderPreview src={src} />
        <figcaption>{u.bannerPage}</figcaption>
      </figure>
      <figure>
        <HeaderPreview src={src} mobile />
        <figcaption>{u.bannerPageMobile}</figcaption>
      </figure>
      <figure>
        <div className="imgf-frame card">
          <img src={src} alt="" />
        </div>
        <figcaption>{u.bannerCard}</figcaption>
      </figure>
    </div>
  );
}

/**
 * Image input with a file picker, drag and drop (phone camera and gallery included), a live preview and
 * client side resizing. The value is a data URL, or an https link when the link toggle is used.
 * Campaign banners also show the recommended pixels and a preview of the page and card frames.
 */
export function ImageUploadField({
  value,
  onChange,
  kind,
  label,
  fieldName,
  invalid = false,
  error,
  banner = false,
}: {
  value: string;
  onChange: (next: string) => void;
  kind: ImageKind;
  label: string;
  fieldName?: string;
  invalid?: boolean;
  error?: React.ReactNode;
  /** Campaign cover: show header-size guidance and header/card previews. */
  banner?: boolean;
}) {
  const { t } = useI18n();
  const u = t.upload;
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"upload" | "link">(value && !value.startsWith("data:") ? "link" : "upload");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function take(file: File | undefined) {
    if (!file) return;
    setProblem(null);
    setBusy(true);
    try {
      onChange(await fileToDataUrl(file, kind));
    } catch (caught) {
      const reason = caught instanceof Error ? caught.message : "";
      setProblem(reason === "type" ? u.errType : reason === "size" ? u.errSize : u.errRead);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const showPreview = value.trim() !== "" && isDisplayableImage(value);
  const shape = kind === "avatar" ? " round" : banner ? " banner" : "";
  const guideId = `${id}-guide`;

  return (
    <div className={`imgf${banner ? " imgf-banner" : ""}`} data-field={fieldName} aria-invalid={invalid || undefined}>
      <div className="imgf-head">
        <span id={`${id}-label`} className="imgf-label">{label}</span>
        <button type="button" className="imgf-toggle" onClick={() => setMode(mode === "upload" ? "link" : "upload")}>
          {mode === "upload" ? u.useLink : u.useFile}
        </button>
      </div>

      {banner ? <BannerGuide id={guideId} /> : null}

      {mode === "link" ? (
        <input
          aria-labelledby={`${id}-label`}
          aria-describedby={banner ? guideId : undefined}
          type="url"
          inputMode="url"
          placeholder="https://"
          value={value.startsWith("data:") ? "" : value}
          aria-invalid={invalid}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <div
          className={`imgf-drop${over ? " over" : ""}${showPreview ? " has" : ""}${banner ? " banner" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setOver(false);
            void take(event.dataTransfer.files?.[0]);
          }}
        >
          <input
            ref={input}
            className="imgf-file"
            type="file"
            accept={IMAGE_MIME_TYPES.join(",")}
            aria-labelledby={`${id}-label`}
            aria-describedby={banner ? guideId : undefined}
            tabIndex={-1}
            onChange={(event) => void take(event.target.files?.[0])}
          />
          {showPreview ? (
            <img className={`imgf-preview${shape}`} src={value} alt={u.preview} />
          ) : (
            <span className={`imgf-empty${shape}`} aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="16" rx="3" />
                <circle cx="9" cy="10" r="1.6" />
                <path d="m21 16-5-5-8 8" />
              </svg>
            </span>
          )}
          <span className="imgf-copy">
            <button type="button" className="btn secondary sm" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? u.working : showPreview ? u.replace : u.choose}
            </button>
            <span className="imgf-hint">{showPreview ? u.hintDone : u.hint}</span>
            {showPreview ? (
              <button type="button" className="imgf-remove" onClick={() => onChange("")}>
                {u.remove}
              </button>
            ) : null}
          </span>
        </div>
      )}
      {mode === "link" && showPreview && !banner ? (
        <img className={`imgf-preview${shape}`} src={value} alt={u.preview} />
      ) : null}
      {banner && showPreview ? <BannerFrames src={value} /> : null}
      <span className="sr-only" role="status" aria-live="polite">{busy ? u.working : ""}</span>
      {problem ? <span className="imgf-error" role="alert">{problem}</span> : null}
      {error}
    </div>
  );
}
