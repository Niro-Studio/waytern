"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { fill, useI18n } from "@/components/I18n";
import { FlatSurface } from "@/components/SurfaceFlat";
import type { SponsorSurface as Surface } from "@/lib/sponsor-surface";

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
    const clean = logoUrl.trim().startsWith("https://") ? logoUrl.trim() : "";
    setPreview(active && (name.trim() || clean) ? { spotId, name: name.trim(), logoUrl: clean } : null);
    return () => setPreview(null);
  }, [setPreview, spotId, active, name, logoUrl]);
}

// three.js is large and needs the browser, so it is only fetched on the client when the viewer mounts.
const Scene = dynamic(() => import("@/components/surface3d/Scene"), {
  ssr: false,
  loading: () => <div className="ss3d-loading" aria-hidden="true" />,
});

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function SponsorSurface({ slug, surface, spots, selectedId }: { slug: string; surface: Surface; spots: SurfaceSpot[]; selectedId: string | null }) {
  const { t } = useI18n();
  const s = t.surface;
  const router = useRouter();
  const ctx = useContext(PreviewCtx);
  const preview = ctx?.preview ?? null;
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  useEffect(() => setWebgl(hasWebGL()), []);

  const choose = useCallback(
    (id: string) => {
      router.push(`/c/${slug}?spot=${id}`, { scroll: false });
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.setTimeout(() => document.getElementById("sponsor")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }), 60);
    },
    [router, slug],
  );
  const labels = useMemo(() => ({ reserved: s.reserved, preview: s.preview }), [s.reserved, s.preview]);
  const item = s.names[surface].replace(/\s*\(.*\)/, "").toLowerCase();
  const open = spots.filter((spot) => spot.status === "available");

  return (
    <section className="ss" aria-labelledby="ss-title">
      <div className="ss-head">
        <h2 id="ss-title">{fill(s.title, { item })}</h2>
        <p className="muted">{s.lead}</p>
      </div>
      {webgl === false ? (
        <FlatSurface slug={slug} surface={surface} spots={spots} selectedId={selectedId} preview={preview} />
      ) : (
        <div className="ss3d">
          <div className="ss3d-stage">
            {webgl ? (
              <Scene
                surface={surface}
                spots={spots}
                selectedId={selectedId}
                preview={preview}
                labels={labels}
                resetSignal={resetSignal}
                onSelect={choose}
                onFail={() => setWebgl(false)}
                ariaLabel={fill(s.title, { item })}
              />
            ) : (
              <div className="ss3d-loading" aria-hidden="true" />
            )}
            <p className="ss3d-hint" aria-hidden="true">
              {s.dragHint}
            </p>
            <button type="button" className="ss3d-reset" onClick={() => setResetSignal((n) => n + 1)}>
              {s.resetView}
            </button>
          </div>
        </div>
      )}
      {open.length > 0 ? (
        <ul className="ss3d-chips" aria-label={s.choose}>
          {open.map((spot) => (
            <li key={spot.id}>
              <button type="button" className={`ss3d-chip${selectedId === spot.id ? " is-selected" : ""}`} onClick={() => choose(spot.id)} aria-pressed={selectedId === spot.id} aria-label={fill(s.pick, { name: spot.name, price: spot.priceUsdc })}>
                <b>{spot.name}</b>
                <span>${spot.priceUsdc.replace(/\.00$/, "")}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** Compact, preview-only 3D viewer: spots are shown as open slots and cannot be reserved from here. */
export function SurfaceViewer({ surface, spots }: { surface: Surface; spots: { name: string; priceUsdc: string }[] }) {
  const { t } = useI18n();
  const s = t.surface;
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => setWebgl(hasWebGL()), []);
  const labels = useMemo(() => ({ reserved: s.reserved, preview: s.preview }), [s.reserved, s.preview]);
  const items = useMemo(
    () => spots.map((spot, index) => ({ id: `preview-${index}`, name: spot.name, priceUsdc: spot.priceUsdc, status: "available", sponsor: null })),
    [spots],
  );
  if (webgl === false) return null;
  return (
    <div className="ss3d-stage is-compact">
      {webgl ? <Scene surface={surface} spots={items} selectedId={null} preview={null} labels={labels} resetSignal={0} onSelect={noop} onFail={() => setWebgl(false)} ariaLabel={s.names[surface]} readOnly /> : <div className="ss3d-loading" aria-hidden="true" />}
      <p className="ss3d-hint" aria-hidden="true">
        {s.livePreview}
      </p>
    </div>
  );
}

function noop() {}
