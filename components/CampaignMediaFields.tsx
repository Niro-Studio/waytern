"use client";

import { useId, useRef, useState } from "react";
import { fill, useI18n } from "@/components/I18n";
import { fileToDataUrl } from "@/components/ImageUploadField";
import { CAMPAIGN_GALLERY_HEIGHT, CAMPAIGN_GALLERY_RATIO, CAMPAIGN_GALLERY_WIDTH } from "@/lib/campaign-banner";
import { MAX_ATTACHMENTS, MAX_ATTACHMENT_LABEL, MAX_GALLERY_IMAGES, MAX_PDF_BYTES, parseVideoUrl, type Attachment } from "@/lib/campaign-media";

export type CampaignMedia = { videoUrl: string; galleryImages: string[]; attachments: Attachment[] };

export const emptyMedia: CampaignMedia = { videoUrl: "", galleryImages: [], attachments: [] };

export function mediaFromCampaign(campaign: { videoUrl?: string | null; galleryImages?: string[]; attachments?: Attachment[] }): CampaignMedia {
  return { videoUrl: campaign.videoUrl ?? "", galleryImages: campaign.galleryImages ?? [], attachments: campaign.attachments ?? [] };
}

/** Request fields for the media. Always sent, so an edit that removes something removes it. */
export function mediaPayload(media: CampaignMedia) {
  return {
    videoUrl: media.videoUrl.trim() || null,
    galleryImages: media.galleryImages,
    attachments: media.attachments.map((item) => ({ label: item.label.trim(), url: item.url.trim() })),
  };
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(file);
  });
}

/** Optional pitch video, photo gallery and supporting documents. Shared by the create and edit forms. */
export function CampaignMediaFields({ value, onChange }: { value: CampaignMedia; onChange: (next: CampaignMedia) => void }) {
  const { t } = useI18n();
  const m = t.media;
  const id = useId();
  const photoInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [docProblem, setDocProblem] = useState<string | null>(null);
  const videoInfo = value.videoUrl.trim() ? parseVideoUrl(value.videoUrl) : null;

  async function addPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setProblem(null);
    setBusy(true);
    const next = [...value.galleryImages];
    try {
      for (const file of Array.from(files)) {
        if (next.length >= MAX_GALLERY_IMAGES) {
          setProblem(m.errCount);
          break;
        }
        next.push(await fileToDataUrl(file, "gallery"));
      }
    } catch {
      setProblem(m.errPhoto);
    } finally {
      setBusy(false);
      if (photoInput.current) photoInput.current.value = "";
      onChange({ ...value, galleryImages: next });
    }
  }

  function setDoc(index: number, patch: Partial<Attachment>) {
    onChange({ ...value, attachments: value.attachments.map((item, i) => (i === index ? { ...item, ...patch } : item)) });
  }

  async function attachFile(index: number, file: File | undefined) {
    if (!file) return;
    setDocProblem(null);
    try {
      if (file.type === "application/pdf") {
        if (file.size > MAX_PDF_BYTES) throw new Error("size");
        setDoc(index, { url: await readAsDataUrl(file) });
      } else {
        setDoc(index, { url: await fileToDataUrl(file, "gallery") });
      }
    } catch {
      setDocProblem(m.errDoc);
    }
  }

  return (
    <fieldset className="media-fields">
      <legend>{m.title}</legend>
      <p className="muted media-lead">{m.lead}</p>

      <label>
        {m.videoLabel}
        <input type="url" inputMode="url" placeholder={m.videoPlaceholder} maxLength={500} value={value.videoUrl} onChange={(event) => onChange({ ...value, videoUrl: event.target.value })} />
        <span className="count">{m.videoHint}</span>
        {value.videoUrl.trim() && !videoInfo ? <span className="imgf-error" role="alert">{m.videoHint}</span> : null}
      </label>

      <div className="media-block">
        <div className="media-row-head">
          <span className="imgf-label">{m.galleryLabel}</span>
          <span className="count">{fill(m.count, { n: String(value.galleryImages.length), max: String(MAX_GALLERY_IMAGES) })}</span>
        </div>
        {value.galleryImages.length > 0 ? (
          <ul className="media-thumbs">
            {value.galleryImages.map((src, index) => (
              <li key={`${index}-${src.slice(-24)}`}>
                <img src={src} alt={fill(m.photoAlt, { n: String(index + 1) })} />
                <button type="button" className="media-x" aria-label={m.removePhoto} onClick={() => onChange({ ...value, galleryImages: value.galleryImages.filter((_, i) => i !== index) })}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <input ref={photoInput} id={`${id}-photos`} className="imgf-file" type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" tabIndex={-1} onChange={(event) => void addPhotos(event.target.files)} />
        <div>
          <button type="button" className="btn secondary sm" disabled={busy || value.galleryImages.length >= MAX_GALLERY_IMAGES} onClick={() => photoInput.current?.click()}>
            {busy ? t.upload.working : m.addPhoto}
          </button>
        </div>
        <span className="count">{fill(m.galleryHint, { w: String(CAMPAIGN_GALLERY_WIDTH), h: String(CAMPAIGN_GALLERY_HEIGHT), ratio: CAMPAIGN_GALLERY_RATIO })}</span>
        {problem ? <span className="imgf-error" role="alert">{problem}</span> : null}
      </div>

      <div className="media-block">
        <div className="media-row-head">
          <span className="imgf-label">{m.docsLabel}</span>
          <span className="count">{fill(m.count, { n: String(value.attachments.length), max: String(MAX_ATTACHMENTS) })}</span>
        </div>
        <span className="count">{m.docsHint}</span>
        {value.attachments.map((item, index) => (
          <div className="media-doc" key={index}>
            <input aria-label={m.docName} placeholder={m.docNamePlaceholder} maxLength={MAX_ATTACHMENT_LABEL} value={item.label} onChange={(event) => setDoc(index, { label: event.target.value })} />
            {item.url.startsWith("data:") ? (
              <span className="media-doc-file">{m.docUploaded}</span>
            ) : (
              <input aria-label={m.docLink} type="url" inputMode="url" placeholder="https://" value={item.url} onChange={(event) => setDoc(index, { url: event.target.value })} />
            )}
            <label className="btn secondary sm media-doc-upload">
              {item.url.startsWith("data:") ? m.docReplace : m.docFile}
              <input className="imgf-file" type="file" accept="application/pdf,image/png,image/jpeg,image/webp,image/gif" tabIndex={-1} onChange={(event) => void attachFile(index, event.target.files?.[0])} />
            </label>
            <button type="button" className="imgf-remove" onClick={() => onChange({ ...value, attachments: value.attachments.filter((_, i) => i !== index) })}>
              {m.removeDoc}
            </button>
          </div>
        ))}
        {docProblem ? <span className="imgf-error" role="alert">{docProblem}</span> : null}
        <div>
          <button type="button" className="btn secondary sm" disabled={value.attachments.length >= MAX_ATTACHMENTS} onClick={() => onChange({ ...value, attachments: [...value.attachments, { label: "", url: "" }] })}>
            {m.addDoc}
          </button>
        </div>
      </div>
    </fieldset>
  );
}
