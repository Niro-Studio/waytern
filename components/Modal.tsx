"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

let locks = 0;

/** Keep page scroll frozen while any overlay is open. Nested overlays share one lock. */
export function useModalLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    locks += 1;
    document.documentElement.classList.add("dm-lock");
    return () => {
      locks -= 1;
      if (locks <= 0) {
        locks = 0;
        document.documentElement.classList.remove("dm-lock");
      }
    };
  }, [active]);
}

export function usePortalReady() {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => setReady(true), []);
  return ready;
}

export function ModalPortal({ children }: { children: ReactNode }) {
  const ready = usePortalReady();
  if (!ready) return null;
  return createPortal(children, document.body);
}

const FOCUSABLE = "button:not(:disabled), [href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex='-1'])";

/** Full viewport dialog. Portaled to document.body so page transforms cannot clip the backdrop. */
export function Modal({
  open = true,
  labelledBy,
  onClose,
  busy = false,
  closeOnBackdrop = true,
  children,
}: {
  open?: boolean;
  labelledBy: string;
  onClose?: () => void;
  busy?: boolean;
  closeOnBackdrop?: boolean;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const [ready, setReady] = useState(false);
  useModalLock(open);

  useLayoutEffect(() => setReady(true), []);

  useEffect(() => {
    if (!open || !ready) return;
    previous.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = panel.current;
    const first = root?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? root)?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && onClose && !busy) {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !root) return;
      const nodes = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (nodes.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }
      const start = nodes[0]!;
      const end = nodes[nodes.length - 1]!;
      if (event.shiftKey && document.activeElement === start) {
        event.preventDefault();
        end.focus();
      } else if (!event.shiftKey && document.activeElement === end) {
        event.preventDefault();
        start.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous.current?.focus();
    };
  }, [open, ready, busy, onClose]);

  if (!open || !ready) return null;
  return createPortal(
    <div
      className="dm-back"
      onMouseDown={(event) => {
        if (closeOnBackdrop && onClose && !busy && event.target === event.currentTarget) onClose();
      }}
    >
      <div ref={panel} className="dm" role="dialog" aria-modal="true" aria-labelledby={labelledBy} tabIndex={-1}>
        {children}
      </div>
    </div>,
    document.body,
  );
}
