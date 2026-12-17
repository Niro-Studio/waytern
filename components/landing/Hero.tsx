"use client";

import { motion, useReducedMotion } from "framer-motion";
import { HeroArt } from "@/components/landing/HeroArt";
import { HeroCanvas } from "@/components/landing/HeroCanvas";

import type { Dict } from "@/lib/i18n";

export function Hero({ t }: { t: Dict["hero"] }) {
  const TITLE = t.words;
  const reduce = useReducedMotion();
  return (
    <section className="lp2-hero" aria-labelledby="hero-title">
      <HeroCanvas />
      <motion.div
        className="lp2-hero-glow"
        aria-hidden="true"
        animate={reduce ? undefined : { scale: [1, 1.14, 1], opacity: [0.85, 1, 0.85] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
      />
      <HeroArt />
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
          <a className="lp2-btn white" href="/campaigns/new">
            {t.start}
            <span className="lp2-arr" aria-hidden="true">→</span>
          </a>
          <a className="lp2-btn outline" href="#campaigns">{t.explore}</a>
        </motion.div>
      </div>
    </section>
  );
}
