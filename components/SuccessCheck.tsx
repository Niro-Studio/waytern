"use client";

import { motion, useReducedMotion } from "framer-motion";

/** Circle that draws itself, then the check mark. SVG only, no assets. */
export function SuccessCheck({ size = 72, label }: { size?: number; label?: string }) {
  const reduce = useReducedMotion();
  return (
    <svg className="success-check" width={size} height={size} viewBox="0 0 72 72" fill="none" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <linearGradient id="sc-g" x1="0" y1="0" x2="72" y2="72" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#303880" />
          <stop offset="0.55" stopColor="#7a3a5a" />
          <stop offset="1" stopColor="#a83a0a" />
        </linearGradient>
      </defs>
      <motion.circle cx="36" cy="36" r="31" stroke="url(#sc-g)" strokeWidth="5" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }} />
      <motion.path d="M22 37.5l10 10 18-21" stroke="url(#sc-g)" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, delay: 0.42, ease: [0.22, 1, 0.36, 1] }} />
    </svg>
  );
}
