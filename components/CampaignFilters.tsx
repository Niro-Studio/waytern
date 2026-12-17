"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/I18n";
import { CATEGORIES_BY_TYPE, ALL_CATEGORIES, type CampaignType } from "@/lib/categories";
import { listToSearch, type ListQuery, type SortKey } from "@/lib/campaign-list";

/** Type chips, category, title search and sort. The state lives in the URL, so results render on the server. */
export function CampaignFilters({ query }: { query: ListQuery }) {
  const router = useRouter();
  const { t, common } = useI18n();
  const [text, setText] = useState(query.q);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const first = useRef(true);

  const go = (next: Partial<ListQuery>) => {
    router.replace(`/campaigns${listToSearch({ ...query, limit: 12, ...next })}`, { scroll: false });
  };

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (text.trim() !== query.q) go({ q: text.trim() });
    }, 350);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const categories = query.type ? CATEGORIES_BY_TYPE[query.type] : ALL_CATEGORIES;
  const types: { id: CampaignType | null; label: string }[] = [
    { id: null, label: t.campaigns.all },
    { id: "individual", label: common.types.individual },
    { id: "community", label: common.types.community },
  ];

  return (
    <div className="cl-filters">
      <div className="lp2-filters" role="group" aria-label={t.campaigns.typeLabel}>
        {types.map((item) => (
          <button
            key={item.id ?? "all"}
            type="button"
            aria-pressed={query.type === item.id}
            onClick={() => {
              go({ type: item.id, category: null });
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="cl-row">
        <label className="cl-field cl-search">
          <span className="sr-only">{t.campaigns.searchLabel}</span>
          <input
            type="search"
            value={text}
            placeholder={t.campaigns.searchPlaceholder}
            onChange={(event) => {
              setText(event.target.value);
            }}
          />
        </label>
        <label className="cl-field">
          <span>{t.campaigns.categoryLabel}</span>
          <select
            value={query.category ?? ""}
            onChange={(event) => {
              go({ category: (event.target.value || null) as ListQuery["category"] });
            }}
          >
            <option value="">{t.campaigns.all}</option>
            {categories.map((category) => (
              <option key={category} value={category}>{common.categories[category]}</option>
            ))}
          </select>
        </label>
        <label className="cl-field">
          <span>{t.campaigns.sortLabel}</span>
          <select
            value={query.sort}
            onChange={(event) => {
              go({ sort: event.target.value as SortKey });
            }}
          >
            {(["closing", "funded", "newest"] as const).map((key) => (
              <option key={key} value={key}>{t.campaigns.sorts[key]}</option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
