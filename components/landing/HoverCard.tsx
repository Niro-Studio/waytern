"use client";

import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { itemVariants } from "@/components/landing/motion";

/**
 * White card. On hover, focus or tap it fades into the brand gradient and a
 * blob follows the pointer inside it. Nothing is active by default.
 * Tilt is optional and mouse-only.
 */
export function HoverCard({ children, className = "", tilt = false, tabIndex }: { children: React.ReactNode; className?: string; tilt?: boolean; tabIndex?: number }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLLIElement>(null);
  const [hot, setHot] = useState(false);

  const bx = useMotionValue(0);
  const by = useMotionValue(0);
  const sx = useSpring(bx, { stiffness: 120, damping: 20 });
  const sy = useSpring(by, { stiffness: 120, damping: 20 });
  const blob = useMotionTemplate`translate3d(${sx}px, ${sy}px, 0)`;

  const rx = useSpring(useMotionValue(0), { stiffness: 140, damping: 16 });
  const ry = useSpring(useMotionValue(0), { stiffness: 140, damping: 16 });

  useEffect(() => {
    if (!hot) return;
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" && ref.current && !ref.current.contains(event.target as Node)) setHot(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [hot]);

  const track = (event: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    bx.set(x - 130);
    by.set(y - 130);
    if (tilt && !reduce && event.pointerType === "mouse") {
      ry.set((x / rect.width - 0.5) * 7);
      rx.set((0.5 - y / rect.height) * 7);
    }
  };

  return (
    <motion.li
      ref={ref}
      variants={itemVariants}
      className={`lp2-card ${className}`}
      data-hot={hot}
      tabIndex={tabIndex}
      style={tilt && !reduce ? { rotateX: rx, rotateY: ry, transformPerspective: 900 } : undefined}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHot(true);
        track(event);
      }}
      onPointerMove={track}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") {
          setHot(false);
          rx.set(0);
          ry.set(0);
        }
      }}
      onPointerDown={(event) => {
        if (event.pointerType !== "mouse") {
          track(event);
          setHot(true);
        }
      }}
      onFocus={() => setHot(true)}
      onBlur={() => setHot(false)}
    >
      <div className="lp2-fill" aria-hidden="true">
        <motion.i style={reduce ? undefined : { transform: blob }} />
      </div>
      {children}
    </motion.li>
  );
}

export function PlusButton() {
  return (
    <span className="lp2-plus" aria-hidden="true">
      <svg className="lp2-plus-a" width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <svg className="lp2-plus-b" width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M1 7h12M8 2l5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
