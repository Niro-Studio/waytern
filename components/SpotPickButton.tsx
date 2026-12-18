"use client";

import { useRouter } from "next/navigation";

/** On a stacked (narrow) layout the sponsor card sits below the content, so bring it into view smoothly. */
export function scrollToSponsor() {
  if (typeof window === "undefined" || !window.matchMedia("(max-width: 959px)").matches) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.setTimeout(() => document.getElementById("sponsor")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }), 60);
}

/** Selects a spot for the sponsor card without a page load: a soft navigation that keeps scroll and tab state. */
export function SpotPickButton({ slug, spotId, label }: { slug: string; spotId: string; label: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn primary sm block"
      onClick={() => {
        router.push(`/c/${slug}?spot=${spotId}`, { scroll: false });
        scrollToSponsor();
      }}
    >
      {label}
    </button>
  );
}
