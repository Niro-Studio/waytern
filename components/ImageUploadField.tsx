"use client";

import { useId, useRef, useState } from "react";
import { useI18n } from "@/components/I18n";
import { IMAGE_MIME_TYPES, isDisplayableImage } from "@/lib/image-url";

export type ImageKind = "cover" | "avatar" | "logo";

/** Longest edge after the resize, and the size the compressor aims for. The server cap is 500 KB. */
const MAX_EDGE: Record<ImageKind, number> = { cover: 1200, avatar: 512, logo: 512 };
const TARGET_BYTES = 250 * 1024;

const bytesOf = (dataUrl: string) => Math.round(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4);

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(file);
  });
}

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
  const formats = kind === "cover" ? ["image/webp", "image/jpeg"] : ["image/webp", "image/png"];
  let scale = Math.min(1, MAX_EDGE[kind] / Math.max(width, height));
  let best: string | null = null;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas");
    if (kind === "cover") {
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

/** Turns a chosen file into a resized data URL. SVG stays as is when it is small, otherwise it is rasterized. */
export async function fileToDataUrl(file: File, kind: ImageKind): Promise<string> {
  const type = file.type || "";
  if (!(IMAGE_MIME_TYPES as readonly string[]).includes(type)) throw new Error("type");
  if (type === "image/svg+xml") {
    const raw = await readAsDataUrl(file);
    if (bytesOf(raw) <= TARGET_BYTES) return raw;
    const image = await loadImage(raw);
    const width = image.naturalWidth || 512;
    const height = image.naturalHeight || 512;
    return compress(image, width, height, kind);
  }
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

/**
 * Image input with a file picker, drag and drop (phone camera and gallery included), a live preview and
 * client side resizing. The value is a data URL, or an https link when the link toggle is used.
 */
export function ImageUploadField({
  value,
  onChange,
  kind,
  label,
  fieldName,
  invalid = false,
  error,
}: {
  value: string;
  onChange: (next: string) => void;
  kind: ImageKind;
  label: string;
  fieldName?: string;
  invalid?: boolean;
  error?: React.ReactNode;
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
  const shape = kind === "avatar" ? " round" : "";

  return (
    <div className="imgf" data-field={fieldName} aria-invalid={invalid || undefined}>
      <div className="imgf-head">
        <span id={`${id}-label`} className="imgf-label">{label}</span>
        <button type="button" className="imgf-toggle" onClick={() => setMode(mode === "upload" ? "link" : "upload")}>
          {mode === "upload" ? u.useLink : u.useFile}
        </button>
      </div>

      {mode === "link" ? (
        <input
          aria-labelledby={`${id}-label`}
          type="url"
          inputMode="url"
          placeholder="https://"
          value={value.startsWith("data:") ? "" : value}
          aria-invalid={invalid}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <div
          className={`imgf-drop${over ? " over" : ""}${showPreview ? " has" : ""}`}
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
      {mode === "link" && showPreview ? (
        <img className={`imgf-preview${shape}`} src={value} alt={u.preview} />
      ) : null}
      <span className="sr-only" role="status" aria-live="polite">{busy ? u.working : ""}</span>
      {problem ? <span className="imgf-error" role="alert">{problem}</span> : null}
      {error}
    </div>
  );
}
