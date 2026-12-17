"use client";

import { useMotionValueEvent, useScroll } from "framer-motion";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LangSwitch } from "@/components/landing/LangSwitch";
import type { Dict, Lang } from "@/lib/i18n";

/**
 * Floating pill header on every page, always visible. White at the top; once the
 * page is scrolled it turns transparent with blur and a subtle border.
 * Logo left, links centered, language selector and CTA right.
 */
export function SiteNav({ t, lang }: { t: Dict["nav"]; lang: Lang }) {
  const { scrollY } = useScroll();
  const pathname = usePathname();
  const [compact, setCompact] = useState(false);
  const landing = pathname === "/";

  useMotionValueEvent(scrollY, "change", (y) => {
    setCompact(y > (landing ? window.innerHeight * 0.6 : 24));
  });

  return (
    <header className="lp2-navwrap">
      <nav className={`lp2-nav${compact ? " compact" : ""}`} aria-label={t.main}>
        <a href="/" className="lp2-logo">
          <img src="/brand/logo-nav.png" alt="Waytern" width={95} height={30} />
        </a>
        <div className="lp2-nav-links">
          <a href="/#how">{t.how}</a>
          <a href="/campaigns" aria-current={pathname === "/campaigns" ? "page" : undefined}>{t.campaigns}</a>
          <a href="/#faq">{t.faq}</a>
        </div>
        <div className="lp2-nav-end">
          <a className="lp2-nav-account" href="/account" aria-label={t.account} title={t.account} aria-current={pathname === "/account" ? "page" : undefined}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-3.6 4.4-5.4 8-5.4s6.5 1.8 8 5.4" /></svg>
          </a>
          <span className="lp2-lang-desktop"><LangSwitch lang={lang} label={t.lang} compact /></span>
          <a className="lp2-btn grad sm" href="/campaigns/new">{t.cta}</a>
          <details className="lp2-menu">
            <summary aria-label={t.menu}>{t.menu}</summary>
            <div className="lp2-menu-panel">
              <a href="/#how">{t.how}</a>
              <a href="/campaigns">{t.campaigns}</a>
              <a href="/#faq">{t.faq}</a>
              <a href="/account">{t.account}</a>
              <LangSwitch lang={lang} label={t.lang} />
            </div>
          </details>
        </div>
      </nav>
    </header>
  );
}
