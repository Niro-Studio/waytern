"use client";

import { useI18n } from "@/components/I18n";
import { SurfaceArt } from "@/components/SurfaceArt";
import { SurfaceViewer } from "@/components/SponsorSurface";
import { surfacesFor, type SponsorSurface } from "@/lib/sponsor-surface";
import type { CampaignType } from "@/lib/categories";

/** Optional step: "carry your sponsors on something physical". A checkbox that opens a card selector. */
export function SurfacePicker({ type, value, onChange, spots }: { type: CampaignType; value: SponsorSurface | null; onChange: (next: SponsorSurface | null) => void; spots?: { name: string; priceUsdc: string }[] }) {
  const { t } = useI18n();
  const s = t.surface;
  const options = surfacesFor(type);
  const first = options[0]!;
  const real = (spots ?? []).filter((spot) => spot.name.trim() && spot.priceUsdc.trim());
  const shown = real.length > 0 ? real : s.sampleSpots.map((name) => ({ name, priceUsdc: "100" }));
  return (
    <div className="sp-pick">
      <label className="sp-pick-ask">
        <input type="checkbox" checked={value !== null} onChange={(event) => onChange(event.target.checked ? (value ?? first) : null)} />
        <span>{s.ask}</span>
      </label>
      {value !== null ? (
        <div className="sp-pick-grid" role="radiogroup" aria-label={s.choose}>
          {options.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={value === option}
              className={`sp-pick-card${value === option ? " on" : ""}`}
              onClick={() => onChange(option)}
            >
              <span className="sp-pick-art"><SurfaceArt surface={option} /></span>
              <b>{s.names[option]}</b>
              <small>{s.hints[option]}</small>
            </button>
          ))}
        </div>
      ) : null}
      {value !== null ? <SurfaceViewer surface={value} spots={shown} /> : null}
    </div>
  );
}
