"use client";

import { motion, useReducedMotion } from "framer-motion";

export type BarRow = { key: string; label: string; value: number; display: string; color: string };

/** Lightweight horizontal bar chart in plain SVG. Bars grow in once when scrolled into view. */
export function BarChart({ rows, ariaLabel }: { rows: BarRow[]; ariaLabel: string }) {
  const reduce = useReducedMotion();
  const max = Math.max(...rows.map((row) => row.value), 0);
  return (
    <ul className="an-bars" aria-label={ariaLabel}>
      {rows.map((row, index) => {
        const pct = max > 0 ? Math.max((row.value / max) * 100, row.value > 0 ? 2 : 0) : 0;
        return (
          <li key={row.key}>
            <div className="an-bar-top">
              <span>{row.label}</span>
              <b className="mono">{row.display}</b>
            </div>
            <svg className="an-bar-svg" height="12" width="100%" role="img" aria-label={`${row.label}: ${row.display}`}>
              <rect x="0" y="0" width="100%" height="12" rx="6" fill="#F6E9E0" />
              <motion.rect
                x="0"
                y="0"
                height="12"
                rx="6"
                fill={row.color}
                initial={reduce ? { width: `${pct}%` } : { width: "0%" }}
                whileInView={{ width: `${pct}%` }}
                viewport={{ once: true, margin: "-20px" }}
                transition={{ duration: 0.7, delay: Math.min(index, 6) * 0.05, ease: [0.22, 1, 0.36, 1] }}
              />
            </svg>
          </li>
        );
      })}
    </ul>
  );
}
