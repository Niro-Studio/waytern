"use client";

import { useMemo, useState } from "react";
import { CampaignTile } from "@/components/landing/CampaignTile";
import { Reveal, StaggerList } from "@/components/landing/motion";
import { LOCALE, type Dict, type Lang } from "@/lib/i18n";
import { filterLanding, type CampaignKind, type LandingCampaign } from "@/lib/landing-examples";

type Filter = "all" | CampaignKind;

/** Featured campaigns in a rounded gray panel. Four cards at most; real ones first, examples fill the rest. */
export function Featured({
  cards,
  t,
  common,
  lang,
  error,
}: {
  cards: LandingCampaign[];
  t: Dict["featured"];
  common: Dict["common"];
  lang: Lang;
  error: string | null;
}) {
  const FILTERS: { id: Filter; label: string }[] = [
    { id: "all", label: t.all },
    { id: "individual", label: t.individual },
    { id: "community", label: t.community },
  ];
  const [filter, setFilter] = useState<Filter>("all");
  const visible = useMemo(() => filterLanding(cards, filter).slice(0, 4), [cards, filter]);
  const text = { common, featured: t, locale: LOCALE[lang] };

  return (
    <section className="lp2-section" id="campaigns">
      <div className="lp2-panel">
        <Reveal className="lp2-panel-head">
          <div>
            <p className="lp2-mono">{t.eyebrow}</p>
            <h2 className="lp2-h2">{t.titleA}<span className="lp2-grad">{t.titleB}</span></h2>
            <p className="lp2-sub">{t.sub}</p>
          </div>
          <a className="lp2-btn white-line" href="/campaigns">{t.viewAll} <span aria-hidden="true">→</span></a>
        </Reveal>
        {error ? <p className="lp2-fine" role="status">{error}</p> : null}
        <div className="lp2-filters" role="group" aria-label={t.filterLabel}>
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => {
                setFilter(item.id);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <StaggerList key={filter} className="lp2-grid lp2-camps">
          {visible.map((card) => (
            <CampaignTile key={card.id} card={card} text={text} />
          ))}
        </StaggerList>
        <p className="lp2-fine">{t.fine}</p>
      </div>
    </section>
  );
}
