"use client";

import { useRouter } from "next/navigation";
import { LANG_COOKIE, type Lang } from "@/lib/i18n";

/** EN / ES selector. Saves the choice in a cookie and localStorage, then re-renders on the server. */
export function LangSwitch({ lang, label }: { lang: Lang; label: string }) {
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
