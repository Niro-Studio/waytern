"use client";

import { useEffect, useRef, useState } from "react";
import { fill, useI18n } from "@/components/I18n";
import { ModalPortal, useModalLock, usePortalReady } from "@/components/Modal";
import { attachmentKind, parseVideoUrl, type Attachment } from "@/lib/campaign-media";

/** Pitch video. YouTube, Vimeo and Loom play in a sandboxed frame; any other https link is shown as a link. */
export function CampaignVideo({ url }: { url: string }) {
  const { t } = useI18n();
  const info = parseVideoUrl(url);
  if (!info) return null;
  return (
    <section className="cs-block" aria-labelledby="cs-video">
      <h2 id="cs-video">{t.media.videoTitle}</h2>
      {info.kind === "embed" ? (
        <div className="cs-video">
          <iframe
            src={info.embedUrl}
            title={t.media.videoTitle}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            allow="fullscreen; picture-in-picture"
            allowFullScreen
          />
        </div>
      ) : (
        <a className="btn secondary" href={info.url} target="_blank" rel="noopener noreferrer nofollow">
          {t.media.videoOpen}
        </a>
      )}
    </section>
  );
}

/** Photo gallery with a simple enlarge dialog. Rendered only when there are photos. */
export function CampaignGallery({ images }: { images: string[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const portaled = usePortalReady();
  useModalLock(open !== null);
  useEffect(() => {
    const el = dialog.current;
    if (!el || !portaled) return;
    if (open !== null && !el.open) el.showModal();
    if (open === null && el.open) el.close();
  }, [open, portaled]);
  if (images.length === 0) return null;
  const alt = (index: number) => fill(t.media.photoAlt, { n: String(index + 1) });
  return (
    <section className="cs-block" aria-labelledby="cs-gallery">
      <h2 id="cs-gallery">{t.media.galleryTitle}</h2>
      <ul className={`cs-gallery n${Math.min(images.length, 4)}`}>
        {images.map((src, index) => (
          <li key={`${index}-${src.slice(-16)}`}>
            <button type="button" onClick={() => setOpen(index)} aria-label={alt(index)}>
              <img src={src} alt={alt(index)} loading="lazy" />
            </button>
          </li>
        ))}
      </ul>
      <ModalPortal>
        <dialog ref={dialog} className="cs-dialog" onClose={() => setOpen(null)} onClick={(event) => { if (event.target === dialog.current) setOpen(null); }}>
          {open !== null ? <img src={images[open]} alt={alt(open)} /> : null}
          <button type="button" className="cs-dialog-x" aria-label="Close" onClick={() => setOpen(null)}>×</button>
        </dialog>
      </ModalPortal>
    </section>
  );
}

function openData(url: string) {
  // Browsers block top-level navigation to data: URLs, so hand the file over as a Blob.
  const [head, body] = url.split(",");
  const mime = /^data:([^;]+);base64$/.exec(head ?? "")?.[1] ?? "application/octet-stream";
  const bytes = Uint8Array.from(atob(body ?? ""), (char) => char.charCodeAt(0));
  const href = URL.createObjectURL(new Blob([bytes], { type: mime }));
  window.open(href, "_blank", "noopener,noreferrer");
  window.setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

/** Supporting documents: labeled https links, or uploaded PDFs and images opened as files. */
export function CampaignAttachments({ items }: { items: Attachment[] }) {
  const { t } = useI18n();
  if (items.length === 0) return null;
  const kindLabel = { pdf: t.media.docPdf, image: t.media.docImage, link: t.media.docLinkKind };
  return (
    <section className="cs-block" aria-labelledby="cs-docs">
      <h2 id="cs-docs">{t.media.docsTitle}</h2>
      <ul className="cs-docs">
        {items.map((item) => {
          const kind = attachmentKind(item.url);
          const inner = (
            <>
              <span className="cs-doc-kind">{kindLabel[kind]}</span>
              <span className="cs-doc-name">{item.label}</span>
              <span className="cs-doc-open">{t.media.open}</span>
            </>
          );
          return (
            <li key={`${item.label}-${item.url.slice(-16)}`}>
              {item.url.startsWith("data:") ? (
                <button type="button" onClick={() => openData(item.url)}>{inner}</button>
              ) : (
                <a href={item.url} target="_blank" rel="noopener noreferrer nofollow">{inner}</a>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
