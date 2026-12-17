"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { fill, useI18n } from "@/components/I18n";
import { PATCH_AREA, SurfaceArt } from "@/components/SurfaceArt";
import { tiltFor, type SponsorSurface as Surface } from "@/lib/sponsor-surface";
import { initials } from "@/lib/present";
import { shortAddress } from "@/lib/stellar/addresses";

export type SurfaceSpot = {
  id: string;
  name: string;
  priceUsdc: string;
  status: string;
  sponsor: { name: string | null; logoUrl: string | null; address: string } | null;
};

type Preview = { spotId: string; name: string; logoUrl: string } | null;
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
    const clean = logoUrl.trim().startsWith("https://") ? logoUrl.trim() : "";
    setPreview(active && (name.trim() || clean) ? { spotId, name: name.trim(), logoUrl: clean } : null);
    return () => setPreview(null);
  }, [setPreview, spotId, active, name, logoUrl]);
}

const FUNDED = ["funded", "approved", "disbursed"];

export function SponsorSurface({ slug, surface, spots, selectedId }: { slug: string; surface: Surface; spots: SurfaceSpot[]; selectedId: string | null }) {
  const { t } = useI18n();
  const s = t.surface;
  const router = useRouter();
  const reduce = useReducedMotion();
  const ctx = useContext(PreviewCtx);
  const preview = ctx?.preview ?? null;
  const area = PATCH_AREA[surface];
  const cols = spots.length <= 2 ? spots.length : spots.length <= 4 ? 2 : 3;
  const rows = Math.ceil(spots.length / Math.max(cols, 1));

  function choose(id: string) {
    router.push(`/c/${slug}?spot=${id}`, { scroll: false });
    window.setTimeout(() => document.getElementById("sponsor")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }), 60);
  }

  return (
    <section className="ss" aria-labelledby="ss-title">
      <div className="ss-head">
        <h2 id="ss-title">{fill(s.title, { item: s.names[surface].replace(/\s*\(.*\)/, "").toLowerCase() })}</h2>
        <p className="muted">{s.lead}</p>
      </div>
      <div className="ss-stage">
        <div className={`ss-canvas ss-${surface}`}>
          <SurfaceArt surface={surface} />
          <div
            className="ss-patch"
            style={{
              left: `${area.x}%`,
              top: `${area.y}%`,
              width: `${area.w}%`,
              height: `${area.h}%`,
              gridTemplateColumns: `repeat(${cols}, 1fr)`,
              gridTemplateRows: `repeat(${rows}, 1fr)`,
            }}
          >
            {spots.map((spot) => {
              const isFunded = FUNDED.includes(spot.status);
              const isPreview = !isFunded && spot.status === "available" && preview?.spotId === spot.id;
              if (isFunded || isPreview) {
                const name = isPreview ? preview!.name : spot.sponsor?.name?.trim() || (spot.sponsor ? shortAddress(spot.sponsor.address) : "");
                const logo = isPreview ? preview!.logoUrl : spot.sponsor?.logoUrl ?? "";
                return (
                  <motion.div
                    key={spot.id}
                    className={`ss-sticker${isPreview ? " is-preview" : ""}`}
                    style={{ rotate: tiltFor(spot.id) }}
                    whileHover={reduce ? undefined : { rotate: 0, scale: 1.07 }}
                    transition={{ type: "spring", stiffness: 320, damping: 20 }}
                    title={`${spot.name} · ${name}`}
                  >
                    {logo ? <img src={logo} alt={name} /> : <span className="ss-sticker-name">{name || initials(spot.name)}</span>}
                    {isPreview ? <i className="ss-tag">{s.preview}</i> : null}
                  </motion.div>
                );
              }
              if (spot.status === "pending") {
                return (
                  <div key={spot.id} className="ss-slot is-pending" title={spot.name}>
                    <b>{spot.name}</b>
                    <span>{s.reserved}</span>
                  </div>
                );
              }
              return (
                <button
                  key={spot.id}
                  type="button"
                  className={`ss-slot${selectedId === spot.id ? " is-selected" : ""}`}
                  onClick={() => choose(spot.id)}
                  aria-label={fill(s.pick, { name: spot.name, price: spot.priceUsdc })}
                >
                  <b>{spot.name}</b>
                  <span>${spot.priceUsdc.replace(/\.00$/, "")}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
