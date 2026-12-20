"use client";

import { useEffect, useState } from "react";

type Flags = { __tfReveal?: boolean; __tfSceneReady?: boolean };

/**
 * A full screen brand cover over the landing (navbar included) while the 3D hero loads behind it.
 * It is part of the server HTML, so there is no flash of the bare page. It lifts only after the scene
 * has drawn, on the first visit and on every later load in the same browser session. The first visit
 * keeps a short minimum so the cover still reads as an intro.
 */
export function IntroCover() {
  const [phase, setPhase] = useState<"on" | "out" | "gone">("on");

  useEffect(() => {
    const w = window as unknown as Flags;
    const reveal = () => {
      w.__tfReveal = true;
      window.dispatchEvent(new Event("tf:reveal"));
    };
    let seen = false;
    try {
      seen = sessionStorage.getItem("tf-intro") === "1";
    } catch {}
    const started = performance.now();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let done = false;
    const lift = () => {
      if (done) return;
      done = true;
      try {
        sessionStorage.setItem("tf-intro", "1");
      } catch {}
      setPhase("out");
      reveal();
      window.setTimeout(() => setPhase("gone"), 900);
    };
    const attempt = () => {
      const minimum = reduce ? 500 : seen ? 0 : 1700;
      const wait = Math.max(0, minimum - (performance.now() - started));
      window.setTimeout(lift, wait);
    };
    if (w.__tfSceneReady || reduce) attempt();
    window.addEventListener("tf:scene", attempt, { once: true });
    // Last resort if the hero never signals. The hero itself falls back to the static story first.
    const cap = window.setTimeout(lift, 12000);
    return () => {
      window.removeEventListener("tf:scene", attempt);
      window.clearTimeout(cap);
    };
  }, []);

  if (phase === "gone") return null;
  return (
    <div className="intro-cover" data-phase={phase} aria-hidden="true">
      <div className="intro-glow" />
      <img className="intro-mark" src="/isotipo-v3.svg" alt="" width={147} height={121} />
    </div>
  );
}
