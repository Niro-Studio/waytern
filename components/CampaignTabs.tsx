"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useI18n } from "@/components/I18n";

type TabKey = "spots" | "details" | "activity";

/** Spots, Details and Activity as accessible tabs. Every panel is rendered, the inactive ones are hidden. */
export function CampaignTabs({ travel, spots, details, activity }: { travel: boolean; spots: ReactNode; details: ReactNode; activity: ReactNode }) {
  const { t } = useI18n();
  const c = t.campaign;
  const base = useId();
  const [active, setActive] = useState<TabKey>("spots");
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const tabs: { key: TabKey; label: string; body: ReactNode }[] = [
    { key: "spots", label: travel ? c.tabSpots : c.tabSpotsOther, body: spots },
    { key: "details", label: c.tabDetails, body: details },
    { key: "activity", label: c.tabActivity, body: activity },
  ];

  function onKey(event: KeyboardEvent, index: number) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const target = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : step ? (index + step + tabs.length) % tabs.length : -1;
    if (target < 0) return;
    event.preventDefault();
    const next = tabs[target]!;
    setActive(next.key);
    refs.current[next.key]?.focus();
  }

  return (
    <div className="cp-tabs">
      <div className="cp-tablist" role="tablist" aria-label={c.tabsAria}>
        {tabs.map((tab, index) => (
          <button
            key={tab.key}
            ref={(node) => {
              refs.current[tab.key] = node;
            }}
            type="button"
            role="tab"
            id={`${base}-tab-${tab.key}`}
            aria-selected={active === tab.key}
            aria-controls={`${base}-panel-${tab.key}`}
            tabIndex={active === tab.key ? 0 : -1}
            className={active === tab.key ? "on" : undefined}
            onClick={() => setActive(tab.key)}
            onKeyDown={(event) => onKey(event, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.key} role="tabpanel" id={`${base}-panel-${tab.key}`} aria-labelledby={`${base}-tab-${tab.key}`} hidden={active !== tab.key} className="cp-panel-body">
          {tab.body}
        </div>
      ))}
    </div>
  );
}
