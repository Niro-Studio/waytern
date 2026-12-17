"use client";

import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { useEffect } from "react";
import { HeroCanvas } from "@/components/landing/HeroCanvas";

import type { Dict } from "@/lib/i18n";

export function Hero({ t }: { t: Dict["hero"] }) {
  const TITLE = t.words;
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 70, damping: 18, mass: 0.6 });
  const y = useSpring(my, { stiffness: 70, damping: 18, mass: 0.6 });

  // Subtle parallax (max 8px) that follows a real mouse. Off for reduced motion and for touch.
  useEffect(() => {
    if (reduce) return;
    const host = document.querySelector(".lp2-hero");
    if (!host) return;
    const move = (event: Event) => {
      const e = event as PointerEvent;
      if (e.pointerType !== "mouse") return;
      const rect = host.getBoundingClientRect();
      mx.set(((e.clientX - rect.left) / rect.width - 0.5) * -16);
      my.set(((e.clientY - rect.top) / rect.height - 0.5) * -16);
    };
    const leave = () => {
      mx.set(0);
      my.set(0);
    };
    host.addEventListener("pointermove", move, { passive: true });
    host.addEventListener("pointerleave", leave);
    return () => {
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
    };
  }, [reduce, mx, my]);

  return (
    <section className="lp2-hero" aria-labelledby="hero-title">
      <motion.img
        className="lp2-hero-bg"
        src="/brand/hero-halftone.jpg"
        alt=""
        aria-hidden="true"
        width={1280}
        height={720}
        style={{ x, y }}
        fetchPriority="high"
        draggable={false}
      />
      <HeroCanvas />
      <div className="lp2-hero-in">
        <h1 id="hero-title" className="lp2-hero-title" aria-label={TITLE.join(" ")}>
          {TITLE.map((word, index) => (
            <motion.span
              key={word + index}
              aria-hidden="true"
              className="lp2-word"
              initial={reduce ? false : { opacity: 0, y: 24, filter: "blur(12px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.7, delay: 0.1 + index * 0.07, ease: [0.22, 1, 0.36, 1] }}
            >
              {word}
            </motion.span>
          ))}
        </h1>
        <motion.p className="lp2-hero-sub" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.75 }}>
          {t.sub}
        </motion.p>
        <motion.div className="lp2-hero-ctas" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.9 }}>
          <a className="lp2-btn white" href="/campaigns/new">{t.start}</a>
          <a className="lp2-btn outline" href="#campaigns">{t.explore}</a>
        </motion.div>
      </div>
    </section>
  );
}
