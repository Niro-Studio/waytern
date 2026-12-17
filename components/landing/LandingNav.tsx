"use client";

import { motion, useMotionValueEvent, useScroll } from "framer-motion";
import { useRef, useState } from "react";

/**
 * Floating pill header. White inside the hero; once the hero is out of view it
 * shrinks, turns transparent with blur and a subtle border, hides while
 * scrolling down fast and returns when scrolling up.
 */
export function LandingNav() {
  const { scrollY } = useScroll();
  const [compact, setCompact] = useState(false);
  const [hidden, setHidden] = useState(false);
  const prev = useRef(0);

  useMotionValueEvent(scrollY, "change", (y) => {
    const delta = y - prev.current;
    prev.current = y;
    setCompact(y > window.innerHeight * 0.7);
    if (y < 80) setHidden(false);
    else if (delta > 14) setHidden(true);
    else if (delta < -4) setHidden(false);
  });

  return (
    <motion.header
      className="lp2-navwrap"
      initial={false}
      animate={{ y: hidden ? -120 : 0, opacity: hidden ? 0 : 1 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <nav className={`lp2-nav${compact ? " compact" : ""}`} aria-label="Main">
        <a href="/" className="lp2-logo">
          <img src="/logo-v3.svg" alt="Waytern" height={24} />
        </a>
        <div className="lp2-nav-links">
          <a href="#how">How it works</a>
          <a href="#campaigns">Campaigns</a>
          <a href="#faq">FAQ</a>
        </div>
        <div className="lp2-nav-end">
          <a className="lp2-btn solid sm" href="/campaigns/new">Start a campaign</a>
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
    </motion.header>
  );
}
