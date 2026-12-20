"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/I18n";
import { ModalPortal, useModalLock, usePortalReady } from "@/components/Modal";

/** Opens the uploaded campaign banner complete, at its original aspect ratio. */
export function CampaignBannerButton({ src, alt }: { src: string; alt: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const portaled = usePortalReady();
  useModalLock(open);

  useEffect(() => {
    const el = dialog.current;
    if (!el || !portaled) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open, portaled]);

  function openBanner() {
    setOpen(true);
  }

  function closeBanner() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <>
      <button ref={trigger} type="button" className="cp-share-btn" onClick={openBanner}>
        {t.campaign.viewBanner}
      </button>
      <ModalPortal>
        <dialog
          ref={dialog}
          className="cs-dialog cp-banner-dialog"
          aria-label={t.campaign.bannerDialog}
          onClose={closeBanner}
          onClick={(event) => {
            event.stopPropagation();
            if (event.target === dialog.current) closeBanner();
          }}
        >
          {open ? <img src={src} alt={alt} /> : null}
          <button type="button" className="cs-dialog-x" aria-label={t.campaign.closeBanner} onClick={closeBanner}>
            ×
          </button>
        </dialog>
      </ModalPortal>
    </>
  );
}
