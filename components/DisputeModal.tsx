"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { fill, useI18n } from "@/components/I18n";
import { ModalPortal, useModalLock, usePortalReady } from "@/components/Modal";
import { DISPUTE_REASON_MAX, DISPUTE_REASON_MIN } from "@/lib/domain/milestones";

/** Simple dialog: a reason and one signature. Closes with Escape or a click outside. */
export function DisputeModal({
  open,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const { t } = useI18n();
  const d = t.desk;
  const [reason, setReason] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const ready = reason.trim().length >= DISPUTE_REASON_MIN;
  const portaled = usePortalReady();
  useModalLock(open);

  useEffect(() => {
    if (!open || !portaled) return;
    area.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, portaled, busy, onClose]);

  return (
    <ModalPortal>
      <AnimatePresence>
        {open ? (
          <motion.div
            className="dm-back"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !busy) onClose();
            }}
          >
            <motion.div
              className="dm"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <h3 id={titleId}>{d.disputeTitle}</h3>
              <p className="small muted">{d.disputeBody}</p>
              <p className="small muted">{t.sign.disputeNote}</p>
              <label>
                {d.disputeReason}
                <textarea
                  ref={area}
                  rows={4}
                  value={reason}
                  maxLength={DISPUTE_REASON_MAX}
                  placeholder={d.disputePlaceholder}
                  onChange={(event) => setReason(event.target.value)}
                />
                <span className="fine">{fill(d.reasonCount, { n: reason.length, max: DISPUTE_REASON_MAX })}</span>
              </label>
              <div className="dm-actions">
                <button type="button" className="btn secondary" disabled={busy} onClick={onClose}>{d.disputeCancel}</button>
                <button type="button" className="btn primary" disabled={busy || !ready} aria-busy={busy} onClick={() => onConfirm(reason.trim())}>
                  {busy ? d.waiting : d.disputeConfirm}
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </ModalPortal>
  );
}
