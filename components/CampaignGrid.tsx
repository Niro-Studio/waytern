"use client";

import { CampaignTile } from "@/components/landing/CampaignTile";
import { StaggerList } from "@/components/landing/motion";
import { DICT, LOCALE, type Dict, type Lang } from "@/lib/i18n";
import type { LandingCampaign } from "@/lib/landing-examples";

export function CampaignGrid({ cards, common, lang }: { cards: LandingCampaign[]; common: Dict["common"]; lang: Lang }) {
  const text = { common, featured: DICT[lang].featured, locale: LOCALE[lang] };
  return (
    <StaggerList className="lp2-grid lp2-camps cl-grid">
      {cards.map((card) => (
        <CampaignTile key={card.id} card={card} text={text} />
      ))}
    </StaggerList>
  );
}
