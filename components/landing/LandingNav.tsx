"use client";

import { useMotionValueEvent, useScroll } from "framer-motion";
import { useState } from "react";
import { LangSwitch } from "@/components/landing/LangSwitch";
import type { Dict, Lang } from "@/lib/i18n";

/**
 * Floating pill header, always visible. White inside the hero; once the hero is
 * out of view it turns transparent with blur and a subtle border.
 * Logo left, links centered, language selector and CTA right.
 */
export function LandingNav({ t, lang }: { t: Dict["nav"]; lang: Lang }) {
  const { scrollY } = useScroll();
  const [compact, setCompact] = useState(false);

  useMotionValueEvent(scrollY, "change", (y) => {
    setCompact(y > window.innerHeight * 0.6);
  });

  return (
    <header className="lp2-navwrap">
      <nav className={`lp2-nav${compact ? " compact" : ""}`} aria-label={t.main}>
        <a href="/" className="lp2-logo">
          <img src="/brand/logo-nav.png" alt="Waytern" width={95} height={30} />
        </a>
        <div className="lp2-nav-links">
          <a href="#how">{t.how}</a>
          <a href="#campaigns">{t.campaigns}</a>
        </div>
        <div className="lp2-nav-end">
          <LangSwitch lang={lang} label={t.lang} />
          <a className="lp2-btn grad sm" href="/campaigns/new">{t.cta}</a>
          <details className="lp2-menu">
            <summary aria-label={t.menu}>{t.menu}</summary>
            <div className="lp2-menu-panel">
              <a href="#how">{t.how}</a>
              <a href="#campaigns">{t.campaigns}</a>
              <a href="/account">{t.wallet}</a>
              <LangSwitch lang={lang} label={t.lang} />
            </div>
          </details>
        </div>
      </nav>
    </header>
  );
}
