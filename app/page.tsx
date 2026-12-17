import "./landing.css";
import { CardGroup, type CardItem } from "@/components/landing/CardGroup";
import { Featured } from "@/components/landing/Featured";
import { Hero } from "@/components/landing/Hero";
import { LandingNav } from "@/components/landing/LandingNav";
import { Reveal } from "@/components/landing/motion";
import { WhyEscrow } from "@/components/landing/WhyEscrow";
import { getNetwork } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { listCampaignCards } from "@/lib/domain/queries";
import { buildLandingCampaigns } from "@/lib/landing-examples";
import { DICT } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const lang = await getLang();
  const t = DICT[lang];
  const toItems = (cards: (typeof t.how.steps)): CardItem[] => cards.map((card, index) => ({ id: `c${index}`, ...card }));
  const network = getNetwork();
  let cards: Awaited<ReturnType<typeof listCampaignCards>> = [];
  let databaseError: string | null = null;
  try {
    cards = await listCampaignCards(getDb());
  } catch {
    databaseError = t.featured.dbError;
  }

  const featured = buildLandingCampaigns(
    cards.map((card) => ({
      id: card.id,
      slug: card.slug,
      eventName: card.eventName,
      builderName: card.builderName,
      location: card.location,
      isExample: card.isExample,
      deadline: card.deadline.toISOString(),
      progress: card.progress,
      spots: card.spots,
    })),
    lang,
  );

  return (
    <main className="lp2">
      <LandingNav t={t.nav} lang={lang} />
      <Hero t={t.hero} />

      <section className="lp2-section" id="cases">
        <Reveal className="lp2-head">
          <p className="lp2-mono">{t.cases.eyebrow}</p>
          <h2 className="lp2-h2">{t.cases.titleA}<span className="lp2-grad">{t.cases.titleB}</span>{t.cases.titleC}</h2>
          <p className="lp2-sub">{t.cases.sub}</p>
        </Reveal>
        <CardGroup items={toItems(t.cases.items)} className="lp2-grid lp2-two" />
        <Reveal className="lp2-sponsor">
          <p><b>{t.cases.sponsorsLead}</b>{t.cases.sponsorsRest}</p>
          <button type="button" className="lp2-btn ghost" disabled aria-disabled="true">
            {t.cases.fundAll} <span className="lp2-soon">{t.cases.soon}</span>
          </button>
        </Reveal>
      </section>

      <section className="lp2-section" id="how">
        <Reveal className="lp2-head">
          <p className="lp2-mono">{t.how.eyebrow}</p>
          <h2 className="lp2-h2">{t.how.titleA}<span className="lp2-grad">{t.how.titleB}</span></h2>
          <p className="lp2-sub">{t.how.sub}</p>
        </Reveal>
        <CardGroup items={toItems(t.how.steps)} className="lp2-grid lp2-four" />
      </section>

      <section className="lp2-section" id="campaigns">
        <Reveal className="lp2-head">
          <p className="lp2-mono">{t.featured.eyebrow}</p>
          <h2 className="lp2-h2">{t.featured.titleA}<span className="lp2-grad">{t.featured.titleB}</span></h2>
          <p className="lp2-sub">{t.featured.sub}</p>
        </Reveal>
        {databaseError ? <p className="lp2-fine" role="status">{databaseError}</p> : null}
        <Featured cards={featured} t={t.featured} lang={lang} />
      </section>

      <WhyEscrow explorerUrl={network.explorerUrl} t={t.escrow} />
    </main>
  );
}
