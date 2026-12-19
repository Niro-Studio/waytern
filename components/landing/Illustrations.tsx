"use client";

import { motion, useReducedMotion } from "framer-motion";
import { CheckCircleI, GlobeI, GroupI, LockI, PersonI, WalletI } from "@/components/Icons2";

/** Small animated scenes. They use currentColor, so they turn white on the gradient. */

export function StepIllustration({ index }: { index: number }) {
  const reduce = useReducedMotion();
  const loop = reduce ? {} : { repeat: Infinity, repeatDelay: 1.6 };
  if (index === 0) {
    return (
      <div className="lp2-ill" aria-hidden="true">
        <svg viewBox="0 0 120 72" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="8" y="4" width="104" height="64" rx="10" />
          {[0, 1, 2].map((row) => (
            <g key={row}>
              <circle cx="26" cy={22 + row * 18} r="5" />
              <motion.path
                d={`M23.5 ${22 + row * 18} l2 2 l3.5 -4`}
                initial={reduce ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.5, delay: 0.4 + row * 0.5, ease: "easeOut", ...loop }}
              />
              <motion.line
                x1="40"
                x2={row === 1 ? 88 : row === 0 ? 96 : 80}
                y1={22 + row * 18}
                y2={22 + row * 18}
                initial={reduce ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.6, delay: 0.2 + row * 0.5, ease: "easeOut", ...loop }}
              />
            </g>
          ))}
        </svg>
      </div>
    );
  }
  if (index === 1) {
    return (
      <div className="lp2-ill" aria-hidden="true">
        <svg viewBox="0 0 120 72" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="10" y="10" width="64" height="52" rx="10" />
          <circle cx="62" cy="36" r="3" />
          <path d="M10 22h64" />
          <motion.path
            d="M84 52c6-12 10-22 14-22s-2 14 3 14 7-8 9-8"
            initial={reduce ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.4, delay: 0.3, ease: "easeInOut", ...loop }}
          />
          <path d="M84 58h30" opacity="0.5" />
        </svg>
      </div>
    );
  }
  if (index === 2) {
    return (
      <div className="lp2-ill" aria-hidden="true">
        <svg viewBox="0 0 120 72" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="38" y="32" width="44" height="34" rx="8" />
          <motion.path
            d="M46 32v-8a14 14 0 0 1 28 0v8"
            initial={reduce ? false : { y: -7 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.7, delay: 0.3, ease: "easeOut", ...loop }}
          />
          <circle cx="60" cy="49" r="3" />
          {[18, 100].map((x, i) => (
            <motion.circle
              key={x}
              cx={x}
              cy="10"
              r="5"
              initial={reduce ? false : { cy: 6, opacity: 0 }}
              animate={{ cy: 40, opacity: [0, 1, 1, 0] }}
              transition={{ duration: 1.6, delay: 0.2 + i * 0.4, ease: "easeIn", ...loop }}
            />
          ))}
        </svg>
      </div>
    );
  }
  return (
    <div className="lp2-ill" aria-hidden="true">
      <svg viewBox="0 0 120 72" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="34" cy="36" r="20" />
        <motion.path
          d="m25 36 7 7 13-14"
          initial={reduce ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.7, delay: 0.3, ease: "easeOut", ...loop }}
        />
        <motion.g
          initial={reduce ? false : { x: -14, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.9, ease: "easeOut", ...loop }}
        >
          <circle cx="92" cy="36" r="14" />
          <path d="M92 29v14M96 32.500c-1-1.5-7-2-7 1.500s7 2 7 5-6 3-7.5 1" />
        </motion.g>
        <path d="M58 36h14m-4-4 4 4-4 4" opacity="0.6" />
      </svg>
    </div>
  );
}

/** Individual campaign: avatar to milestone chips, with a progress bar. */
export function IndividualDiagram({ who, chips, progress }: { who: string; chips: string[]; progress: string }) {
  const reduce = useReducedMotion();
  const amounts = ["$250", "$150", "$50"];
  return (
    <div className="lp2-dia" aria-hidden="true">
      <div className="lp2-dia-row">
        <div className="lp2-dia-node">
          <span className="lp2-dia-avatar"><PersonI size={20} /></span>
          <span className="lp2-dia-cap">{who}</span>
        </div>
        <span className="lp2-dia-line" />
        <div className="lp2-dia-chips">
          {chips.map((chip, i) => (
            <motion.span
              key={chip}
              className="lp2-dia-chip"
              initial={reduce ? false : { opacity: 0, x: -10 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.5, delay: 0.15 * i, ease: [0.22, 1, 0.36, 1] }}
            >
              {chip} <b>{amounts[i]}</b>
            </motion.span>
          ))}
        </div>
      </div>
      <div className="lp2-dia-meter"><motion.i
        initial={reduce ? false : { scaleX: 0 }}
        whileInView={{ scaleX: 100 / 450 }}
        viewport={{ once: true }}
        transition={{ duration: 1.1, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
      /></div>
      <span className="lp2-dia-cap">{progress}</span>
    </div>
  );
}

/** Community project: group icon to a three-stage timeline with checks. */
export function CommunityDiagram({ who, stages }: { who: string; stages: string[] }) {
  const reduce = useReducedMotion();
  return (
    <div className="lp2-dia" aria-hidden="true">
      <div className="lp2-dia-row">
        <div className="lp2-dia-node">
          <span className="lp2-dia-avatar"><GroupI size={20} /></span>
          <span className="lp2-dia-cap">{who}</span>
        </div>
        <span className="lp2-dia-line" />
        <ol className="lp2-dia-tl">
          {stages.map((stage, i) => (
            <motion.li
              key={stage}
              data-done={i < 2}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.5, delay: 0.18 * i, ease: [0.22, 1, 0.36, 1] }}
            >
              <CheckCircleI size={18} />
              <span>{stage}</span>
            </motion.li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** Scholarship and grant programs: globe to application, proof and payout chips. */
export function ScholarshipDiagram({ who, chips }: { who: string; chips: string[] }) {
  const reduce = useReducedMotion();
  return (
    <div className="lp2-dia" aria-hidden="true">
      <div className="lp2-dia-row">
        <div className="lp2-dia-node">
          <span className="lp2-dia-avatar"><GlobeI size={20} /></span>
          <span className="lp2-dia-cap">{who}</span>
        </div>
        <span className="lp2-dia-line" />
        <div className="lp2-dia-chips">
          {chips.map((chip, i) => (
            <motion.span
              key={chip}
              className="lp2-dia-chip"
              initial={reduce ? false : { opacity: 0, x: -10 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.5, delay: 0.15 * i, ease: [0.22, 1, 0.36, 1] }}
            >
              {chip}
            </motion.span>
          ))}
        </div>
      </div>
    </div>
  );
}

export { WalletI, LockI };
