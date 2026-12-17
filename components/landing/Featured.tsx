"use client";

import { useMemo, useState } from "react";
import { HoverCard } from "@/components/landing/HoverCard";
import { CountUp, StaggerList } from "@/components/landing/motion";
import { LOCALE, type Dict, type Lang } from "@/lib/i18n";
import { filterLanding, type CampaignKind, type LandingCampaign } from "@/lib/landing-examples";

type Filter = "all" | CampaignKind;

export function Featured({ cards, t, lang }: { cards: LandingCampaign[]; t: Dict["featured"]; lang: Lang }) {
  const FILTERS: { id: Filter; label: string }[] = [
    { id: "all", label: t.all },
    { id: "individual", label: t.individual },
    { id: "community", label: t.community },
  ];
  const [filter, setFilter] = useState<Filter>("all");
  const visible = useMemo(() => filterLanding(cards, filter), [cards, filter]);

  return (
    <>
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
        {visible.map((card) => {
          const percent = card.total > 0 ? Math.min(100, Math.round((card.raised / card.total) * 100)) : 0;
          const body = (
            <>
              <div className="lp2-tags">
                <span className="lp2-tag">{card.kind === "individual" ? t.individual : t.community}</span>
                {card.isExample ? <span className="lp2-tag solid">{t.example}</span> : null}
              </div>
              <h3>{card.title}</h3>
              <p className="lp2-owner">{card.owner} · {card.place}</p>
              <p className="lp2-money">
                <CountUp value={card.raised} prefix="$" locale={LOCALE[lang]} /> <span>{t.of} ${card.total.toLocaleString(LOCALE[lang])} USDC</span>
              </p>
              <div className="lp2-meter" role="img" aria-label={`${card.raised} ${t.of} ${card.total} USDC ${t.funded}`}>
                <i style={{ transform: `scaleX(${percent / 100})` }} />
              </div>
              <ul className="lp2-chips" aria-label={t.milestones}>
                {card.milestones.map((milestone) => (
                  <li key={milestone.name}>{milestone.name}</li>
                ))}
              </ul>
              <p className="lp2-foot">{t.closes} {card.closes}</p>
            </>
          );
          return (
            <HoverCard key={card.id} tilt>
              {card.href ? <a href={card.href}>{body}</a> : <div>{body}</div>}
            </HoverCard>
          );
        })}
      </StaggerList>
      <p className="lp2-fine">{t.fine}</p>
    </>
  );
}
