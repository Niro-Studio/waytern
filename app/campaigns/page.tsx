import type { Metadata } from "next";
import { CampaignFilters } from "@/components/CampaignFilters";
import { CampaignGrid } from "@/components/CampaignGrid";
import { Reveal } from "@/components/landing/motion";
import { getDb } from "@/lib/db/client";
import { listCampaignCards } from "@/lib/domain/queries";
import { listToSearch, parseListQuery, queryCampaigns } from "@/lib/campaign-list";
import { DICT } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { APP } from "@/lib/i18n-app";
import { mapRealCampaigns } from "@/lib/landing-examples";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = APP[await getLang()].campaigns;
  return { title: t.title, description: t.sub, openGraph: { title: `${t.title} · Waytern`, description: t.sub } };
}

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const lang = await getLang();
  const t = APP[lang].campaigns;
  const common = DICT[lang].common;
  const query = parseListQuery(await searchParams);
  let failed = false;
  let all: ReturnType<typeof mapRealCampaigns> = [];
  try {
    const cards = await listCampaignCards(getDb());
    all = mapRealCampaigns(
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
  } catch {
    failed = true;
  }
  const result = queryCampaigns(all, query);
  const filtering = Boolean(query.type || query.category || query.q);
  const count = result.total === 1 ? t.countOne : t.count.replace("{n}", String(result.total));
  const moreHref = `/campaigns${listToSearch({ ...query, limit: query.limit + 12 })}`;

  return (
    <main className="ap lp2-page">
      <Reveal className="lp2-head">
        <p className="lp2-mono">{t.eyebrow}</p>
        <h1 className="lp2-h2">{t.title}</h1>
        <p className="lp2-sub">{t.sub}</p>
      </Reveal>
      {all.length > 0 || filtering ? <CampaignFilters query={query} /> : null}
      {failed ? <p className="lp2-fine" role="status">{t.dbError}</p> : null}
      {result.items.length > 0 ? (
        <>
          <p className="cl-count" aria-live="polite">{count}</p>
          <CampaignGrid cards={result.items} common={common} lang={lang} />
          {result.hasMore ? (
            <div className="cl-more"><a className="lp2-btn white-line" href={moreHref}>{t.loadMore}</a></div>
          ) : null}
        </>
      ) : (
        <div className="cl-empty">
          <img src="/brand/isotipo-gradient.png" alt="" width={72} height={59} />
          <h2>{all.length === 0 && !filtering ? t.emptyTitle : t.noResults}</h2>
          <p>{all.length === 0 && !filtering ? t.emptyBody : ""}</p>
          {all.length === 0 && !filtering ? (
            <a className="lp2-btn grad" href="/campaigns/new">{t.start}</a>
          ) : (
            <a className="lp2-btn white-line" href="/campaigns">{t.clear}</a>
          )}
        </div>
      )}
    </main>
  );
}
