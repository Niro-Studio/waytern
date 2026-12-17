"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { fill, useI18n } from "@/components/I18n";
import { DEPTH, PATCH_AREA, SurfaceArt } from "@/components/SurfaceArt";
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

  // 3D pose. Plain CSS 3D transforms driven by springs: no WebGL. A mouse tilts the object on hover,
  // a finger or pen drags it sideways, and it eases back to its resting pose.
  const REST = { x: 12, y: -22 };
  const stageRef = useRef<HTMLDivElement>(null);
  const px = useMotionValue(REST.x);
  const py = useMotionValue(REST.y);
  const rx = useSpring(px, { stiffness: 120, damping: 16, mass: 0.7 });
  const ry = useSpring(py, { stiffness: 120, damping: 16, mass: 0.7 });
  const sheen = useTransform(ry, [-48, 48], ["15%", "85%"]);
  const sheenY = useTransform(rx, [-6, 26], ["10%", "90%"]);
  const sheenBg = useTransform([sheen, sheenY], ([sx, sy]) => `radial-gradient(circle at ${sx} ${sy}, rgba(255,255,255,.55) 0%, rgba(255,255,255,0) 55%)`);
  const shadowX = useTransform(ry, [-48, 48], [28, -28]);
  const shadowScale = useTransform(rx, [-6, 26], [0.92, 1.08]);
  const drag = useRef<{ x: number; y: number; ry: number; rx: number } | null>(null);
  const depth = DEPTH[surface];
  const layers = Math.min(28, Math.max(4, Math.ceil(depth / 1.6)));

  function pose(event: React.PointerEvent) {
    if (reduce) return;
    const box = stageRef.current?.getBoundingClientRect();
    if (!box) return;
    if (event.pointerType === "mouse" && !drag.current) {
      const nx = ((event.clientX - box.left) / box.width - 0.5) * 2;
      const ny = ((event.clientY - box.top) / box.height - 0.5) * 2;
      py.set(REST.y + nx * 26);
      px.set(REST.x - ny * 12);
    } else if (drag.current) {
      const dx = event.clientX - drag.current.x;
      const dy = event.clientY - drag.current.y;
      py.set(Math.max(-48, Math.min(48, drag.current.ry + dx * 0.25)));
      px.set(Math.max(-6, Math.min(26, drag.current.rx - dy * 0.15)));
    }
  }
  function release() {
    drag.current = null;
    py.set(REST.y);
    px.set(REST.x);
  }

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
      <div
        className="ss-stage"
        ref={stageRef}
        onPointerMove={pose}
        onPointerLeave={release}
        onPointerDown={(event) => {
          if (event.pointerType !== "mouse") drag.current = { x: event.clientX, y: event.clientY, ry: py.get(), rx: px.get() };
        }}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <motion.div className="ss-shadow" aria-hidden="true" style={{ x: shadowX, scale: shadowScale }} />
        <div className={`ss-canvas ss-${surface}`}>
          <motion.div className="ss-obj" style={{ rotateX: reduce ? REST.x : rx, rotateY: reduce ? REST.y : ry }}>
            <div className="ss-slab" style={{ transform: `translateZ(${depth / 2}px)` }} aria-hidden="true">
              {Array.from({ length: layers }, (_, i) => {
                const front = i === layers - 1;
                return (
                  <div
                    key={i}
                    className="ss-layer"
                    style={{ transform: `translateZ(${-(layers - 1 - i) * (depth / layers)}px)`, filter: front ? undefined : `brightness(${0.55 + (i / layers) * 0.3})` }}
                  >
                    <SurfaceArt surface={surface} />
                  </div>
                );
              })}
            </div>
            <motion.div className="ss-sheen" aria-hidden="true" style={{ background: sheenBg, transform: `translateZ(${depth / 2 + 1}px)` }} />
            <div
              className="ss-patch"
              style={{
                left: `${area.x}%`,
                top: `${area.y}%`,
                width: `${area.w}%`,
                height: `${area.h}%`,
                gridTemplateColumns: `repeat(${cols}, 1fr)`,
                gridTemplateRows: `repeat(${rows}, 1fr)`,
                transform: `translateZ(${depth / 2 + 2}px)`,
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
                    style={{ rotate: tiltFor(spot.id), z: 6 }}
                    whileHover={reduce ? undefined : { rotate: 0, scale: 1.08, z: 22 }}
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
          </motion.div>
        </div>
      </div>
    </section>
  );
}
