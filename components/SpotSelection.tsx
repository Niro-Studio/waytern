"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { FundChoice } from "@/components/FundChoice";
import { SpotDesk } from "@/components/SpotDesk";
import type { NetworkProps } from "@/components/escrow-client";
import type { CampaignView } from "@/lib/domain/queries";

type Ctx = { selectedId: string | null; select: (id: string) => void };
const SpotSelectionCtx = createContext<Ctx | null>(null);

/** Gently brings the sponsor card into view, only on the stacked (narrow) layout. */
export function scrollToSponsorDesk() {
  if (typeof window === "undefined" || !window.matchMedia("(max-width: 959px)").matches) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.setTimeout(() => {
    const el = document.getElementById("spot-desk") ?? document.getElementById("sponsor");
    el?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, 60);
}

/**
 * Keeps the selected spot in client state, seeded from `?spot=`. Picking a spot swaps the desk and the 3D
 * preview instantly. The URL is mirrored with history.replaceState, so there is no navigation, no server
 * re-render and no scroll reset.
 */
export function SpotSelectionProvider({ initialId, children }: { initialId: string | null; children: ReactNode }) {
  const [selectedId, setSelectedId] = useState<string | null>(initialId);
  const select = useCallback((id: string) => {
    setSelectedId(id);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("spot", id);
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    } catch {
      /* the URL is a convenience, never block the selection */
    }
    scrollToSponsorDesk();
  }, []);
  const value = useMemo(() => ({ selectedId, select }), [selectedId, select]);
  return <SpotSelectionCtx.Provider value={value}>{children}</SpotSelectionCtx.Provider>;
}

export function useSpotSelection(): Ctx {
  return useContext(SpotSelectionCtx) ?? { selectedId: null, select: () => {} };
}

/** Wraps a spot card so it is highlighted when selected. */
export function SpotSlot({ spotId, className, children }: { spotId: string; className: string; children: ReactNode }) {
  const { selectedId } = useSpotSelection();
  return <article className={`${className}${selectedId === spotId ? " sel" : ""}`}>{children}</article>;
}

/** The sponsor desk for whichever spot is currently selected. */
export function SelectedSpotDesk({ campaign, network, escrowConfigured }: { campaign: CampaignView; network: NetworkProps; escrowConfigured: boolean }) {
  const { selectedId } = useSpotSelection();
  const spot = campaign.spots.find((item) => item.id === selectedId) ?? campaign.spots[0];
  if (!spot) return null;
  return (
    <div id="spot-desk">
      <FundChoice campaign={campaign} escrowConfigured={escrowConfigured} network={network}>
        <SpotDesk key={spot.id} campaign={campaign} spot={spot} escrowConfigured={escrowConfigured} network={network} />
      </FundChoice>
    </div>
  );
}
