"use client";

import { motion, useReducedMotion } from "framer-motion";

const TITLE = ["Back", "the", "people", "and", "projects", "moving", "forward."];

export function Hero({ networkLabel }: { networkLabel: string }) {
  const reduce = useReducedMotion();
  return (
    <section className="lp2-hero" aria-labelledby="hero-title">
      <div className="lp2-dots" aria-hidden="true" />
      <div className="lp2-dots shimmer" aria-hidden="true" />
      <motion.div
        className="lp2-hero-glow"
        aria-hidden="true"
        animate={reduce ? undefined : { scale: [1, 1.14, 1], opacity: [0.85, 1, 0.85] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
      />

      <nav className="lp2-nav" aria-label="Main">
        <a href="/" className="lp2-logo">
          <img src="/logo-on-blue.svg" alt="Waytern" height={28} />
        </a>
        <div className="lp2-nav-links">
          <a href="#how">How it works</a>
          <a href="#campaigns">Campaigns</a>
          <a href="#faq">FAQ</a>
        </div>
        <div className="lp2-nav-end">
          <a className="lp2-btn white sm" href="/campaigns/new">Start a campaign</a>
          <details className="lp2-menu">
            <summary aria-label="Menu">Menu</summary>
            <div className="lp2-menu-panel">
              <a href="#how">How it works</a>
              <a href="#campaigns">Campaigns</a>
              <a href="#faq">FAQ</a>
              <a href="/account">Connect wallet</a>
            </div>
          </details>
        </div>
      </nav>

      <div className="lp2-hero-in">
        <motion.span className="lp2-pill" initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          Built on Stellar · {networkLabel}
        </motion.span>
        <h1 id="hero-title" className="lp2-hero-title" aria-label={TITLE.join(" ")}>
          {TITLE.map((word, index) => (
            <motion.span
              key={word + index}
              aria-hidden="true"
              className="lp2-word"
              initial={reduce ? false : { opacity: 0, y: 28, filter: "blur(14px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.7, delay: 0.15 + index * 0.08, ease: [0.22, 1, 0.36, 1] }}
            >
              {word}
            </motion.span>
          ))}
        </h1>
        <motion.p className="lp2-hero-sub" initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.9 }}>
          Waytern is a marketplace of campaigns with milestones funded in escrow. Your USDC is held on Stellar and released when a milestone is met.
        </motion.p>
        <motion.div className="lp2-hero-ctas" initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 1.05 }}>
          <a className="lp2-btn white" href="/campaigns/new">Start a campaign</a>
          <a className="lp2-btn outline" href="#campaigns">Explore campaigns</a>
        </motion.div>
      </div>
    </section>
  );
}
