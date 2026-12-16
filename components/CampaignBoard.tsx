"use client";

import { useMemo, useState } from "react";
import { CampaignCard, type CampaignCardModel } from "@/components/CampaignCard";

type Filter = "soon" | "funded" | "hack" | "conf" | "all";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "soon", label: "Closing soon" },
  { id: "funded", label: "Most funded" },
  { id: "hack", label: "Hackathons" },
  { id: "conf", label: "Conferences" },
];

export function CampaignBoard({ cards }: { cards: CampaignCardModel[] }) {
  const [filter, setFilter] = useState<Filter>("soon");
  const visible = useMemo(() => applyFilter(cards, filter), [cards, filter]);
  const showsExample = visible.some((card) => card.isExample);

  return (
    <>
      <div className="sec-head">
        <div>
          <div className="eyebrow">Open campaigns</div>
          <h2 className="sec" style={{ marginTop: 10 }}>Builders looking for a sponsor</h2>
        </div>
        <button type="button" className="btn secondary sm" onClick={() => setFilter("all")}>View all</button>
      </div>
      <div className="filters" role="tablist" aria-label="Campaign filters">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={filter === item.id ? "on" : undefined}
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {cards.length > 0 && visible.length === 0 ? <p className="muted">No campaigns in this filter.</p> : null}
      <div className="grid3">
        {visible.map((card, index) => (
          <CampaignCard key={card.id} card={card} tone={index} />
        ))}
      </div>
      {showsExample ? (
        <p className="small muted" style={{ marginTop: 18 }}>
          Example campaigns shown until the first real ones are published. Amounts are test USDC.
        </p>
      ) : null}
    </>
  );
}

function applyFilter(cards: CampaignCardModel[], filter: Filter): CampaignCardModel[] {
  const copy = [...cards];
  if (filter === "soon") {
    return copy.sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
  }
  if (filter === "funded") {
    return copy.sort((a, b) => b.progress.percent - a.progress.percent);
  }
  if (filter === "hack") return copy.filter((card) => /hackathon/i.test(`${card.eventName}`));
  if (filter === "conf") return copy.filter((card) => /conference/i.test(`${card.eventName}`));
  return copy;
}
