"use client";

import { useMemo, useState } from "react";
import { HoverCard } from "@/components/landing/HoverCard";
import { CountUp, StaggerList } from "@/components/landing/motion";
import { filterLanding, type CampaignKind, type LandingCampaign } from "@/lib/landing-examples";

type Filter = "all" | CampaignKind;
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "individual", label: "Individual" },
  { id: "community", label: "Community" },
];

export function Featured({ cards }: { cards: LandingCampaign[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const visible = useMemo(() => filterLanding(cards, filter), [cards, filter]);

  return (
    <>
      <div className="lp2-filters" role="group" aria-label="Filter campaigns">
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
                <span className="lp2-tag">{card.kind === "individual" ? "Individual" : "Community"}</span>
                {card.isExample ? <span className="lp2-tag solid">Example</span> : null}
              </div>
              <h3>{card.title}</h3>
              <p className="lp2-owner">{card.owner} · {card.place}</p>
              <p className="lp2-money">
                <CountUp value={card.raised} prefix="$" /> <span>of ${card.total.toLocaleString("en-US")} USDC</span>
              </p>
              <div className="lp2-meter" role="img" aria-label={`${card.raised} of ${card.total} USDC funded`}>
                <i style={{ transform: `scaleX(${percent / 100})` }} />
              </div>
              <ul className="lp2-chips" aria-label="Milestones">
                {card.milestones.map((milestone) => (
                  <li key={milestone.name}>{milestone.name}</li>
                ))}
              </ul>
              <p className="lp2-foot">Closes {card.closes}</p>
            </>
          );
          return (
            <HoverCard key={card.id} tilt>
              {card.href ? <a href={card.href}>{body}</a> : <div>{body}</div>}
            </HoverCard>
          );
        })}
      </StaggerList>
      <p className="lp2-fine">Cards marked Example are illustrations, not live campaigns. Amounts are test USDC.</p>
    </>
  );
}
