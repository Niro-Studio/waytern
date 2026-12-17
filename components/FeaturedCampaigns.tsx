"use client";

import { useMemo, useState } from "react";
import { filterLanding, type CampaignKind, type LandingCampaign } from "@/lib/landing-examples";

type Filter = "all" | CampaignKind;

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "individual", label: "Individual" },
  { id: "community", label: "Community" },
];

export function FeaturedCampaigns({ cards }: { cards: LandingCampaign[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const visible = useMemo(() => filterLanding(cards, filter), [cards, filter]);

  return (
    <>
      <div className="lp-filters" role="group" aria-label="Filter campaigns">
        {FILTERS.map((item) => (
          <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <ul className="lp-grid lp-camps">
        {visible.map((card, index) => {
          const percent = card.total > 0 ? Math.min(100, Math.round((card.raised / card.total) * 100)) : 0;
          const body = (
            <>
              <div className="lp-camp-top">
                <span className={`lp-tag ${card.kind}`}>{card.kind === "individual" ? "Individual" : "Community"}</span>
                {card.isExample ? <span className="lp-tag example">Example</span> : null}
              </div>
              <h3>{card.title}</h3>
              <p className="lp-camp-owner">{card.owner} · {card.place}</p>
              <div className="lp-meter" role="img" aria-label={`${card.raised} of ${card.total} USDC funded`}>
                <i style={{ width: `${percent}%` }} />
              </div>
              <p className="lp-camp-money">
                <b>${card.raised}</b> of ${card.total} USDC
              </p>
              <ul className="lp-chips" aria-label="Milestones">
                {card.milestones.map((milestone) => (
                  <li key={milestone.name}>{milestone.name}</li>
                ))}
              </ul>
              <p className="lp-camp-foot">Closes {card.closes}</p>
            </>
          );
          return (
            <li key={card.id} className={`lp-card lp-camp${index === 0 ? " feature" : ""}`}>
              {card.href ? <a href={card.href}>{body}</a> : <div>{body}</div>}
            </li>
          );
        })}
      </ul>
      <p className="lp-fine">Cards marked Example are illustrations, not live campaigns. Amounts are test USDC.</p>
    </>
  );
}
