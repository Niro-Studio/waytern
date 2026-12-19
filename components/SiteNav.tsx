"use client";

import { useMotionValueEvent, useScroll } from "framer-motion";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useI18n } from "@/components/I18n";
import { useSession } from "@/components/Session";
import { shortAddress } from "@/lib/stellar/addresses";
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
  const { t: app } = useI18n();
  const session = useSession();
  const label = session.profile?.displayName ?? (session.address ? shortAddress(session.address) : "");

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
          <a href="/proof" aria-current={pathname === "/proof" ? "page" : undefined}>{t.proof}</a>
          <a href="/#faq">{t.faq}</a>
        </div>
        <div className="lp2-nav-end">
          {session.address ? (
            <a className="lp2-nav-me" href="/account" aria-label={app.auth.account} title={app.auth.account} aria-current={pathname === "/account" ? "page" : undefined}>
              <span className="avatar sm" aria-hidden="true">
                {session.profile?.avatarUrl ? <img src={session.profile.avatarUrl} alt="" /> : label.slice(0, 1).toUpperCase()}
              </span>
              <span className="lp2-nav-me-text">
                <b>{session.profile?.displayName ?? shortAddress(session.address)}</b>
                {session.profile ? <small className="mono">{shortAddress(session.address)}</small> : null}
              </span>
            </a>
          ) : (
            <button type="button" className="lp2-nav-connect" onClick={() => void session.signIn()} disabled={session.busy}>
              {session.busy ? app.auth.connecting : app.auth.connect}
            </button>
          )}
          <span className="lp2-lang-desktop"><LangSwitch lang={lang} label={t.lang} compact /></span>
          <a className="lp2-btn grad sm" href="/campaigns/new">{t.cta}</a>
          <details className="lp2-menu">
            <summary aria-label={t.menu}>{t.menu}</summary>
            <div className="lp2-menu-panel">
              <a href="/#how">{t.how}</a>
              <a href="/campaigns">{t.campaigns}</a>
              <a href="/proof">{t.proof}</a>
              <a href="/#faq">{t.faq}</a>
              <a href="/account">{t.account}</a>
              {!session.address ? <button type="button" className="lp2-menu-out" onClick={() => void session.signIn()}>{app.auth.connect}</button> : null}
              {session.address ? <button type="button" className="lp2-menu-out" onClick={() => void session.signOut()}>{app.auth.signOut}</button> : null}
              <LangSwitch lang={lang} label={t.lang} />
            </div>
          </details>
        </div>
      </nav>
    </header>
  );
}
