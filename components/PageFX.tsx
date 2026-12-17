"use client";

import { useEffect } from "react";

/**
 * Pointer and scroll reactivity for the landing. Writes CSS variables only:
 * --mx/--my on the hero (cursor or finger), --sx/--sy on the card under the
 * pointer, --p (hero scroll progress) and --dp (dark section progress).
 * Does nothing when the user prefers reduced motion.
 */
export function PageFX() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const hero = document.querySelector<HTMLElement>(".lp-hero");
    const dark = document.querySelector<HTMLElement>(".lp-dark");

    const onPointer = (event: PointerEvent) => {
      if (hero) {
        const r = hero.getBoundingClientRect();
        if (event.clientY >= r.top && event.clientY <= r.bottom) {
          hero.style.setProperty("--mx", `${event.clientX - r.left}px`);
          hero.style.setProperty("--my", `${event.clientY - r.top}px`);
        }
      }
      const card = (event.target as Element | null)?.closest<HTMLElement>(".lp-card");
      if (card) {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--sx", `${event.clientX - r.left}px`);
        card.style.setProperty("--sy", `${event.clientY - r.top}px`);
      }
    };

    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (hero) {
          const p = Math.min(1, Math.max(0, window.scrollY / Math.max(1, hero.offsetHeight)));
          hero.style.setProperty("--p", p.toFixed(3));
        }
        if (dark) {
          const r = dark.getBoundingClientRect();
          const dp = Math.min(1, Math.max(0, (window.innerHeight - r.top) / (window.innerHeight + r.height)));
          dark.style.setProperty("--dp", dp.toFixed(3));
        }
      });
    };

    document.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      document.removeEventListener("pointermove", onPointer);
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
