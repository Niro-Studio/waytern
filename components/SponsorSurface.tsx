"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Price } from "@/components/CurrencyContext";
import { fill, useI18n } from "@/components/I18n";
import { useSpotSelection } from "@/components/SpotSelection";
import { StudioSurface } from "@/components/StudioSurface";
import { isDisplayableImage } from "@/lib/image-url";
import type { Cell, SponsorSurface as Surface } from "@/lib/sponsor-surface";

export type SurfaceSpot = {
  id: string;
  name: string;
  priceUsdc: string;
  status: string;
  sponsor: { name: string | null; logoUrl: string | null; address: string } | null;
};

export type Preview = { spotId: string; name: string; logoUrl: string } | null;
const PreviewCtx = createContext<{ preview: Preview; setPreview: (value: Preview) => void } | null>(null);

/** Shares what the sponsor is typing in the desk with the viewer, so the sticker previews live. */
export function SurfacePreviewProvider({ children }: { children: React.ReactNode }) {
  const [preview, setPreview] = useState<Preview>(null);
  const value = useMemo(() => ({ preview, setPreview }), [preview]);
  return <PreviewCtx.Provider value={value}>{children}</PreviewCtx.Provider>;
}

/** Used by SpotDesk. A no-op where the provider is not mounted. */
export function useSurfacePreviewSetter(spotId: string, active: boolean, name: string, logoUrl: string) {
  const ctx = useContext(PreviewCtx);
  const setPreview = ctx?.setPreview;
  useEffect(() => {
    if (!setPreview) return;
    const clean = isDisplayableImage(logoUrl) ? logoUrl.trim() : "";
    setPreview(active && (name.trim() || clean) ? { spotId, name: name.trim(), logoUrl: clean } : null);
    return () => setPreview(null);
  }, [setPreview, spotId, active, name, logoUrl]);
}

export function SponsorSurface({
  surface,
  spots,
  layout,
}: {
  slug?: string;
  surface: Surface;
  spots: SurfaceSpot[];
  layout?: Cell[] | null;
}) {
  const { t } = useI18n();
  const s = t.surface;
  const { selectedId, select: choose } = useSpotSelection();
  const ctx = useContext(PreviewCtx);
  const preview = ctx?.preview ?? null;
  const item = s.names[surface].replace(/\s*\(.*\)/, "").toLowerCase();
  const open = spots.filter((spot) => spot.status === "available");

  return (
    <section className="ss" aria-labelledby="ss-title">
      <div className="ss-head">
        <h2 id="ss-title">{fill(s.title, { item })}</h2>
        <p className="muted">{s.lead}</p>
      </div>
      <StudioSurface surface={surface} spots={spots} layout={layout} selectedId={selectedId} preview={preview} interactive onSelect={choose} />
      {open.length > 0 ? (
        <ul className="ss3d-chips" aria-label={s.choose}>
          {open.map((spot) => (
            <li key={spot.id}>
              <button type="button" className={`ss3d-chip${selectedId === spot.id ? " is-selected" : ""}`} onClick={() => choose(spot.id)} aria-pressed={selectedId === spot.id} aria-label={fill(s.pick, { name: spot.name, price: spot.priceUsdc })}>
                <b>{spot.name}</b>
                <span><Price usdc={spot.priceUsdc} compact /></span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** Compact studio preview. Spots are shown as open slots and cannot be reserved from here. */
export function SurfaceViewer({
  surface,
  spots,
  layout,
  editable = false,
  onLayoutChange,
}: {
  surface: Surface;
  spots: { name: string; priceUsdc: string }[];
  layout?: Cell[] | null;
  editable?: boolean;
  onLayoutChange?: (next: Cell[] | null) => void;
}) {
  const items = useMemo(
    () => spots.map((spot, index) => ({ id: `preview-${index}`, name: spot.name, priceUsdc: spot.priceUsdc, status: "available", sponsor: null })),
    [spots],
  );
  return <StudioSurface surface={surface} spots={items} layout={layout} compact editable={editable} onLayoutChange={onLayoutChange} />;
}
