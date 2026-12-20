"use client";

import { motion } from "framer-motion";
import { CategoryIcon } from "@/components/Icons2";
import { CountUp, itemVariants } from "@/components/landing/motion";
import { campaignCoverSrc } from "@/lib/campaign-banner";
import type { Dict } from "@/lib/i18n";
import type { LandingCampaign } from "@/lib/landing-examples";

const HEADS = [
  "linear-gradient(135deg, #303880 0%, #7a3a5a 48%, #a83a0a 100%)",
  "linear-gradient(135deg, #3b4a9a 0%, #6f8fe6 40%, #ffa364 100%)",
  "linear-gradient(135deg, #6f8fe6 0%, #c9b9d6 38%, #fd7118 100%)",
  "linear-gradient(135deg, #303880 0%, #6f8fe6 45%, #f6ebe2 100%)",
];

export type TileText = {
  common: Dict["common"];
  featured: Dict["featured"];
  locale: string;
  /** Preview before publishing: show the goal instead of "$0 of $X". */
  goal?: string;
};

/** Campaign card: the uploaded banner fills the header when a cover exists, otherwise the gradient stays. */
export function CampaignTile({ card, text }: { card: LandingCampaign; text: TileText }) {
  const { common, featured } = text;
  const percent = card.total > 0 ? Math.min(100, Math.round((card.raised / card.total) * 100)) : 0;
  const head = HEADS[Object.keys(common.categories).indexOf(card.category) % HEADS.length];
  const cover = campaignCoverSrc(card.coverUrl);
  const body = (
    <>
      <div className={`lp2-ct-head${cover ? " has-cover" : ""}`} style={cover ? undefined : { background: head }}>
        {cover ? <img className="lp2-ct-cover" src={cover} alt="" loading="lazy" /> : null}
        {cover ? null : (
          <>
            <div className="lp2-ct-grain" aria-hidden="true" />
            <div className="lp2-tags">
              <span className="lp2-tag solid">{common.types[card.kind]}</span>
              {card.isExample ? <span className="lp2-tag solid">{featured.example}</span> : null}
            </div>
            <span className="lp2-ct-icon"><CategoryIcon category={card.category} size={30} /></span>
            <span className="lp2-ct-cat">{common.categories[card.category]}</span>
          </>
        )}
      </div>
      <div className="lp2-ct-body">
        {cover ? (
          <p className="lp2-ct-meta">
            <span>{common.categories[card.category]}</span>
            {card.isExample ? <span>{featured.example}</span> : null}
          </p>
        ) : null}
        <h3>{card.title}</h3>
        <p className="lp2-owner">{[card.owner, card.place].filter(Boolean).join(" · ")}</p>
        {text.goal ? (
          <p className="lp2-money lp2-goal">{text.goal}</p>
        ) : (
          <>
            <p className="lp2-money">
              <CountUp value={card.raised} prefix="$" locale={text.locale} /> <span>{featured.of} ${card.total.toLocaleString(text.locale)} USDC</span>
            </p>
            <div className="lp2-meter" role="img" aria-label={`${card.raised} ${featured.of} ${card.total} USDC ${featured.funded}`}>
              <i style={{ transform: `scaleX(${percent / 100})` }} />
            </div>
          </>
        )}
        <ul className="lp2-chips" aria-label={featured.milestones}>
          {card.milestones.slice(0, 4).map((milestone) => (
            <li key={milestone.name}>{milestone.name}</li>
          ))}
        </ul>
        {card.closes ? <p className="lp2-foot">{featured.closes} {card.closes}</p> : null}
      </div>
    </>
  );
  return (
    <motion.li variants={itemVariants} className="lp2-ct">
      {card.href ? <a href={card.href}>{body}</a> : <div>{body}</div>}
    </motion.li>
  );
}
