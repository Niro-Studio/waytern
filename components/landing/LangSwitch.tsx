"use client";

import { useRouter } from "next/navigation";
import { LANG_COOKIE, type Lang } from "@/lib/i18n";

/** EN / ES selector. Saves the choice in a cookie and localStorage, then re-renders on the server. */
export function LangSwitch({ lang, label, compact = false }: { lang: Lang; label: string; compact?: boolean }) {
  const router = useRouter();
  const choose = (next: Lang) => {
    if (next === lang) return;
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    try {
      localStorage.setItem(LANG_COOKIE, next);
    } catch {
      /* storage can be blocked; the cookie is enough */
    }
    document.documentElement.lang = next;
    router.refresh();
  };
  if (compact) {
    // One state: shows the language you would switch to.
    const other: Lang = lang === "en" ? "es" : "en";
    return (
      <button type="button" className="lp2-lang-one" lang={other} title={`${label}: ${other.toUpperCase()}`} aria-label={`${label}: ${other.toUpperCase()}`} onClick={() => choose(other)}>
        {other.toUpperCase()}
      </button>
    );
  }
  return (
    <div className="lp2-lang" role="group" aria-label={label}>
      {(["en", "es"] as const).map((code) => (
        <button key={code} type="button" lang={code} aria-pressed={lang === code} onClick={() => { choose(code); }}>
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
