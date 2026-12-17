"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useEffect } from "react";

const STROKE = "rgba(255,255,255,0.28)";

/** One drawn outline. Dotted lines use CSS instead (framer owns the dash array while it draws). */
function Line({ d, i = 0, reduce }: { d: string; i?: number; reduce: boolean | null }) {
  return (
    <motion.path
      d={d}
      initial={reduce ? false : { pathLength: 0, opacity: 0 }}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={{ duration: 1.2, delay: 0.15 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
    />
  );
}

function Dotted({ d, delay = 0 }: { d: string; delay?: number }) {
  return <path className="art-flow" d={d} style={{ animationDelay: `${delay}s` }} />;
}

function Node({ cx, cy, r = 3.5, delay = 0 }: { cx: number; cy: number; r?: number; delay?: number }) {
  return (
    <g className="art-node" style={{ animationDelay: `${delay}s` }}>
      <circle cx={cx} cy={cy} r={r} />
      <circle cx={cx} cy={cy} r={r + 4} opacity="0.55" />
    </g>
  );
}

function Laptop({ reduce }: { reduce: boolean | null }) {
  const lines = [
    "M58 30 L222 16 L240 150 L74 166 Z", // lid
    "M69 41 L212 28 L227 139 L82 153 Z", // screen
    "M74 166 L240 150 L288 192 L26 210 Z", // deck
    "M26 210 L26 217 L288 199 L288 192", // front edge
    "M128 194 L188 189 L192 199 L130 204 Z", // trackpad
    "M64 182 L250 165 M52 190 L266 172", // key rows
  ];
  return (
    <svg viewBox="0 0 320 250" fill="none" stroke={STROKE} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g vectorEffect="non-scaling-stroke">
        {lines.map((d, i) => <Line key={d} d={d} i={i} reduce={reduce} />)}
        {/* stickers on the screen */}
        <g className="art-pulse" style={{ animationDelay: "0.2s" }}><circle cx="98" cy="72" r="12" /></g>
        <g className="art-pulse" style={{ animationDelay: "1.1s" }}><path d="M142 62 L160 94 L124 96 Z" /></g>
        <g className="art-pulse" style={{ animationDelay: "2s" }}><path d="M176 56 L201 53 L204 79 L179 82 Z" /></g>
        <g className="art-pulse" style={{ animationDelay: "0.7s" }}><path d="M108 116 L108 132 M100 124 L116 124" /></g>
        <g className="art-pulse" style={{ animationDelay: "1.6s" }}><path d="M160 118 L182 116 L178 134 L158 136 Z" opacity="0.8" /></g>
        <Dotted d="M228 92 C262 76 268 46 296 34" />
        <Node cx={296} cy={34} delay={0.4} />
        <Dotted d="M40 214 C14 230 20 244 46 244" delay={0.6} />
        <Node cx={46} cy={244} r={3} delay={1.4} />
      </g>
    </svg>
  );
}

function Suitcase({ reduce }: { reduce: boolean | null }) {
  const lines = [
    "M50 92 Q50 84 58 84 L150 80 Q160 80 160 90 L162 262 Q162 272 152 272 L58 276 Q50 276 50 268 Z", // front
    "M160 90 L184 82 Q192 80 192 88 L194 252 Q194 260 186 262 L162 270", // side
    "M76 84 L76 40 M132 81 L132 38", // telescopic posts
    "M70 40 L70 33 Q70 29 76 29 L134 27 Q139 27 139 32 L139 38 Z", // handle bar
    "M82 100 L82 264 M105 99 L105 266 M128 98 L128 264", // ribs
    "M62 276 L62 280 M150 272 L150 276", // wheel stems
    "M148 124 C170 138 158 154 146 164", // tag string
    "M130 164 L156 159 L162 192 L136 198 Z", // tag
    "M141 172 L152 170 M142 180 L155 178", // tag lines
  ];
  return (
    <svg viewBox="0 0 270 320" fill="none" stroke={STROKE} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g vectorEffect="non-scaling-stroke">
        {lines.map((d, i) => <Line key={d} d={d} i={i} reduce={reduce} />)}
        <circle cx="62" cy="290" r="9" />
        <circle cx="150" cy="287" r="9" />
        <circle cx="146" cy="169" r="2.5" />
        <Dotted d="M196 60 C240 40 258 96 226 128 C206 150 214 186 244 208" />
        <Node cx={196} cy={60} delay={0.2} />
        <Node cx={226} cy={128} r={3} delay={1.2} />
        <Node cx={244} cy={208} delay={2} />
        <Dotted d="M44 226 C16 206 20 164 44 146" delay={0.8} />
        <Node cx={44} cy={146} r={3} delay={0.9} />
      </g>
    </svg>
  );
}

/**
 * Two fine line illustrations behind the hero copy. They draw in once, float forever, and shift a few
 * pixels with the pointer at a different depth than the dot canvas. All of it stops for reduced motion.
 */
export function HeroArt() {
  const reduce = useReducedMotion();
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const lx = useSpring(px, { stiffness: 60, damping: 18 });
  const ly = useSpring(py, { stiffness: 60, damping: 18 });
  // Different depths so the two drawings and the dot canvas do not move as one.
  const leftX = useTransform(lx, (v) => v * -12);
  const leftY = useTransform(ly, (v) => v * -7);
  const rightX = useTransform(lx, (v) => v * -18);
  const rightY = useTransform(ly, (v) => v * -10);

  useEffect(() => {
    if (reduce) return;
    const host = document.querySelector<HTMLElement>(".lp2-hero");
    if (!host) return;
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const box = host.getBoundingClientRect();
      px.set(((event.clientX - box.left) / box.width - 0.5) * 2);
      py.set(((event.clientY - box.top) / box.height - 0.5) * 2);
    };
    const leave = () => {
      px.set(0);
      py.set(0);
    };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    return () => {
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
    };
  }, [reduce, px, py]);

  return (
    <div className="lp2-art-wrap" aria-hidden="true">
      <motion.div className="lp2-art left" style={{ x: leftX, y: leftY }}>
        <motion.div
          animate={reduce ? undefined : { y: [0, -5, 0, 5, 0], rotate: [0, 1, 0, -1, 0] }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        >
          <Laptop reduce={reduce} />
        </motion.div>
      </motion.div>
      <motion.div className="lp2-art right" style={{ x: rightX, y: rightY }}>
        <motion.div
          animate={reduce ? undefined : { y: [0, 5, 0, -5, 0], rotate: [0, -1, 0, 1, 0] }}
          transition={{ duration: 11.5, repeat: Infinity, ease: "easeInOut", delay: 1.2 }}
        >
          <Suitcase reduce={reduce} />
        </motion.div>
      </motion.div>
    </div>
  );
}
