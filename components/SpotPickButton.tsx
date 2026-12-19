"use client";

import { useSpotSelection } from "@/components/SpotSelection";

/** Selects a spot for the sponsor card without any navigation: client state, no reload, no scroll jump. */
export function SpotPickButton({ spotId, label }: { slug?: string; spotId: string; label: string }) {
  const { select } = useSpotSelection();
  return (
    <button type="button" className="btn primary sm block" onClick={() => select(spotId)}>
      {label}
    </button>
  );
}
