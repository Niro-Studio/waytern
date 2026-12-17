"use client";

import { motion, useReducedMotion } from "framer-motion";
import { HeroCanvas } from "@/components/landing/HeroCanvas";

const TITLE = ["Back", "the", "people", "and", "projects", "moving", "forward."];

export function Hero() {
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
          Waytern is a marketplace of campaigns with milestones funded in escrow. Your USDC is held on Stellar and released when a milestone is met.
        </motion.p>
        <motion.div className="lp2-hero-ctas" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.9 }}>
          <a className="lp2-btn white" href="/campaigns/new">Start a campaign</a>
          <a className="lp2-btn outline" href="#campaigns">Explore campaigns</a>
        </motion.div>
      </div>
    </section>
  );
}
