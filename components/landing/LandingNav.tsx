"use client";

import { useMotionValueEvent, useScroll } from "framer-motion";
import { useState } from "react";

/**
 * Floating pill header, always visible. White inside the hero; once the hero is
 * out of view it turns transparent with blur and a subtle border.
 */
export function LandingNav() {
  const { scrollY } = useScroll();
  const [compact, setCompact] = useState(false);

  useMotionValueEvent(scrollY, "change", (y) => {
    setCompact(y > window.innerHeight * 0.6);
  });

  return (
    <header className="lp2-navwrap">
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
    </header>
  );
}
