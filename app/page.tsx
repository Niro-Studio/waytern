import { CaseCards, StepCards } from "@/components/landing/CaseCards";
import { IntroCover } from "@/components/landing/IntroCover";
import { Featured } from "@/components/landing/Featured";
import { TernFlightHero } from "@/components/landing/TernFlightHero";
import { Reveal } from "@/components/landing/motion";
import { WhyEscrow } from "@/components/landing/WhyEscrow";
import { getNetwork } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { listCampaignCards } from "@/lib/domain/queries";
import { DICT } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { buildLandingCampaigns } from "@/lib/landing-examples";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const lang = await getLang();
  const t = DICT[lang];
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
      title: card.title,
      campaignType: card.campaignType,
      category: card.category,
      coverUrl: card.coverUrl,
      createdAt: card.createdAt,
      builderName: card.builderName,
      location: card.location,
      isExample: card.isExample,
      deadline: card.deadline ? card.deadline.toISOString() : null,
      progress: card.progress,
      spots: card.spots,
    })),
    lang,
  );

  return (
    <main className="lp2">
      <IntroCover />
      <TernFlightHero t={t.hero} />

      <section className="lp2-section" id="cases">
        <Reveal className="lp2-head">
          <p className="lp2-mono">{t.cases.eyebrow}</p>
          <h2 className="lp2-h2">{t.cases.titleA}<span className="lp2-grad">{t.cases.titleB}</span>{t.cases.titleC}</h2>
          <p className="lp2-sub">{t.cases.sub}</p>
        </Reveal>
        <CaseCards t={t.cases} />
        <Reveal className="lp2-sponsor">
          <p><b>{t.cases.sponsorsLead}</b>{t.cases.sponsorsRest}</p>
          <a className="lp2-btn ghost" href="/campaigns">{t.cases.fundAll}</a>
        </Reveal>
      </section>

      <section className="lp2-section" id="how">
        <Reveal className="lp2-head">
          <p className="lp2-mono">{t.how.eyebrow}</p>
          <h2 className="lp2-h2">{t.how.titleA}<span className="lp2-grad">{t.how.titleB}</span></h2>
          <p className="lp2-sub">{t.how.sub}</p>
        </Reveal>
        <StepCards steps={t.how.steps} />
      </section>

      <Featured cards={featured} t={t.featured} common={t.common} lang={lang} error={databaseError} />

      <WhyEscrow explorerUrl={network.explorerUrl} t={t.escrow} />

      <section className="lp2-section" id="faq">
        <Reveal className="lp2-head center">
          <p className="lp2-mono">{t.faq.eyebrow}</p>
          <h2 className="lp2-h2">{t.faq.titleA}<span className="lp2-grad">{t.faq.titleB}</span></h2>
        </Reveal>
        <Reveal className="lp2-faq">
          {t.faq.items.map((item, index) => (
            <details key={item.q} open={index === 0}>
              <summary>
                {item.q}
                <span className="lp2-faq-ic" aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path className="h" d="M1 7h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /><path className="v" d="M7 1v12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
                </span>
              </summary>
              <p>{item.a}</p>
            </details>
          ))}
        </Reveal>
      </section>
    </main>
  );
}
