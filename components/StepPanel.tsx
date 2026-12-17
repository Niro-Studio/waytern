"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect } from "react";

export function scrollToTop() {
  if (typeof window === "undefined") return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
}

/** Subtle sideways transition between wizard steps. `dir` is 1 going forward, -1 going back. */
export function StepPanel({ stepKey, dir, children }: { stepKey: string | number; dir: 1 | -1; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const shift = reduce ? 0 : 28;
  return (
    <AnimatePresence mode="wait" initial={false} custom={dir}>
      <motion.div
        key={stepKey}
        custom={dir}
        variants={{
          enter: (d: number) => ({ opacity: 0, x: d * shift }),
          center: { opacity: 1, x: 0 },
          exit: (d: number) => ({ opacity: 0, x: -d * shift }),
        }}
        initial="enter"
        animate="center"
        exit="exit"
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/**
 * Focuses a field once its step has mounted (steps animate in), scrolls the message into view and
 * restarts the shake. Returns the cleanup so a later change cancels the wait.
 */
export function useFocusField(field: string | null, tick: number, step: number) {
  useEffect(() => {
    if (!field) return;
    let frame = 0;
    let tries = 0;
    const run = () => {
      const node = document.querySelector<HTMLElement>(`[data-field="${CSS.escape(field)}"]`);
      if (!node) {
        if (tries++ < 40) frame = requestAnimationFrame(run);
        return;
      }
      node.focus({ preventScroll: true });
      node.classList.remove("shake");
      void node.offsetWidth;
      node.classList.add("shake");
      (document.getElementById("field-error") ?? node).scrollIntoView({ block: "center" });
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [field, tick, step]);
}
