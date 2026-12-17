"use client";

import { motion, useReducedMotion } from "framer-motion";
import { CountUp } from "@/components/landing/motion";

const COLORS = ["#FD7118", "#FFA364", "#303880"];

/** Radial progress in plain SVG. */
export function ProgressRing({ percent, label, locale }: { percent: number; label: string; locale: string }) {
  const reduce = useReducedMotion();
  const value = Math.max(0, Math.min(100, percent));
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="pv-ring" role="img" aria-label={label}>
      <svg width="104" height="104" viewBox="0 0 104 104" aria-hidden="true">
        <defs>
          <linearGradient id="pv-g" x1="0" y1="0" x2="104" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#303880" />
            <stop offset="0.6" stopColor="#FD7118" />
            <stop offset="1" stopColor="#FFA364" />
          </linearGradient>
        </defs>
        <circle cx="52" cy="52" r={radius} fill="none" stroke="#eceef6" strokeWidth="10" />
        <motion.circle
          cx="52"
          cy="52"
          r={radius}
          fill="none"
          stroke="url(#pv-g)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          transform="rotate(-90 52 52)"
          initial={{ strokeDashoffset: reduce ? circumference * (1 - value / 100) : circumference }}
          animate={{ strokeDashoffset: circumference * (1 - value / 100) }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <span className="pv-ring-n"><CountUp value={Math.round(value)} suffix="%" locale={locale} /></span>
    </div>
  );
}

export type Segment = { name: string; amount: string; filled: boolean };

/** One segment per spot or milestone, sized by amount. Filled once funded. The legend carries the text. */
export function SegmentedBar({ segments, fundedLabel, openLabel }: { segments: Segment[]; fundedLabel: string; openLabel: string }) {
  const reduce = useReducedMotion();
  return (
    <div className="pv-seg">
      <div className="pv-seg-bar" aria-hidden="true">
        {segments.map((segment, index) => (
          <span key={index} className="pv-seg-cell" style={{ flexGrow: Math.max(Number(segment.amount) || 1, 1), borderColor: COLORS[index % COLORS.length] }}>
            {segment.filled ? (
              <motion.i
                style={{ background: COLORS[index % COLORS.length] }}
                initial={reduce ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.7, delay: 0.1 * index, ease: [0.22, 1, 0.36, 1] }}
              />
            ) : null}
          </span>
        ))}
      </div>
      <ul className="pv-seg-legend">
        {segments.map((segment, index) => (
          <li key={index}>
            <span className="pv-dot" style={{ background: COLORS[index % COLORS.length] }} aria-hidden="true" />
            <span>{segment.name}</span>
            <b>${segment.amount}</b>
            <span className="pv-state">{segment.filled ? fundedLabel : openLabel}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
