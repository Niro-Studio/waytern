import type { Metadata } from "next";
import { BarChart, type BarRow } from "@/components/BarChart";
import { LocalDate } from "@/components/LocalDate";
import { XlmEquivalent } from "@/components/XlmEquivalent";
import { explorerContractUrl, getNetwork } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { loadAnalytics, type VolumeRow } from "@/lib/domain/analytics";
import { DICT, LOCALE } from "@/lib/i18n";
import { APP } from "@/lib/i18n-app";
import { getLang } from "@/lib/i18n-server";
import { cachedOraclePrices } from "@/lib/stellar/reflector";
import { FX_CURRENCIES, type FeedMeta } from "@/lib/stellar/reflector-math";
import { shortAddress } from "@/lib/stellar/addresses";

export const dynamic = "force-dynamic";

const NAVY = "#0A1047";
const BLUE = "#303880";
const ORANGE = "#FD7118";
const PEACH = "#FFA364";
const STATE_COLOR: Record<string, string> = { available: PEACH, pending: BLUE, funded: ORANGE, approved: BLUE, disbursed: NAVY };
const PALETTE = [NAVY, BLUE, ORANGE, PEACH];

export async function generateMetadata(): Promise<Metadata> {
  const t = APP[await getLang()].analytics;
  return { title: t.eyebrow, description: t.metaDescription, openGraph: { title: `${t.title} · Waytern`, description: t.metaDescription } };
}

export default async function AnalyticsPage() {
  const lang = await getLang();
  const t = APP[lang].analytics;
  const common = DICT[lang].common;
  const locale = LOCALE[lang];
  const network = getNetwork();
  const data = await loadAnalytics(getDb(), network.name);
  const o = APP[lang].oracle;
  const prices = await cachedOraclePrices();
  const feedRows: { symbol: string; feed: FeedMeta | undefined }[] = [{ symbol: "XLM", feed: prices.feeds.XLM }, ...FX_CURRENCIES.map((symbol) => ({ symbol, feed: prices.feeds[symbol] }))];
  const rate = new Intl.NumberFormat(locale, { maximumSignificantDigits: 6 });
  const usd = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = new Intl.NumberFormat(locale);
  const money = (value: string) => `$${usd.format(Number(value))}`;

  const volumeRows = (rows: VolumeRow[], label: (key: string) => string): { campaigns: BarRow[]; volume: BarRow[] } => ({
    campaigns: rows.map((row, i) => ({ key: row.key, label: label(row.key), value: row.campaigns, display: `${row.campaigns} ${t.campaignsLabel}`, color: PALETTE[i % PALETTE.length]! })),
    volume: rows.map((row, i) => ({ key: row.key, label: label(row.key), value: Number(row.volumeUsdc), display: `${money(row.volumeUsdc)} USDC`, color: PALETTE[i % PALETTE.length]! })),
  });
  const types = volumeRows(data.byType, (key) => common.types[key as keyof typeof common.types] ?? key);
  const categories = volumeRows(data.byCategory, (key) => common.categories[key as keyof typeof common.categories] ?? key);
  const funnel: BarRow[] = data.funnel.map((row) => ({ key: row.status, label: t.states[row.status] ?? row.status, value: row.count, display: num.format(row.count), color: STATE_COLOR[row.status] ?? BLUE }));

  const kpis: { key: string; label: string; value: React.ReactNode; note?: string }[] = [
    { key: "raised", label: t.kpis.raised, value: <>{money(data.kpis.raisedUsdc)} <small>USDC</small></>, note: t.kpiNote.raised },
    { key: "released", label: t.kpis.released, value: <>{money(data.kpis.releasedUsdc)} <small>USDC</small></>, note: t.kpiNote.released },
    { key: "campaigns", label: t.kpis.campaigns, value: num.format(data.kpis.activeCampaigns) },
    { key: "spots", label: t.kpis.spots, value: num.format(data.kpis.fundedSpots) },
    { key: "sponsors", label: t.kpis.sponsors, value: num.format(data.kpis.uniqueSponsors) },
    { key: "profiles", label: t.kpis.profiles, value: num.format(data.kpis.profiles) },
  ];

  return (
    <main className="ap an">
      <p className="lp2-mono">[ {t.eyebrow} ]</p>
      <h1 className="ap-title">{t.title}</h1>
      <p className="ap-lead">{t.lead}</p>

      <dl className="an-kpis">
        {kpis.map((kpi) => (
          <div className="card an-kpi" key={kpi.key}>
            <dt>{kpi.label}</dt>
            <dd>{kpi.value}</dd>
            {kpi.key === "raised" ? <XlmEquivalent usdc={data.kpis.raisedUsdc} /> : null}
            {kpi.note ? <span className="small muted">{kpi.note}</span> : null}
          </div>
        ))}
      </dl>

      <section className="an-grid">
        <div className="card an-card">
          <h2>{t.byType}</h2>
          {types.campaigns.length === 0 ? <p className="muted">{t.chartEmpty}</p> : (
            <>
              <BarChart rows={types.campaigns} ariaLabel={`${t.byType}: ${t.campaignsLabel}`} />
              <p className="small muted an-sub">{t.volumeLabel}</p>
              <BarChart rows={types.volume} ariaLabel={`${t.byType}: ${t.volumeLabel}`} />
            </>
          )}
        </div>
        <div className="card an-card">
          <h2>{t.funnel}</h2>
          <p className="small muted">{t.funnelNote}</p>
          <BarChart rows={funnel} ariaLabel={t.funnel} />
        </div>
        <div className="card an-card an-wide">
          <h2>{t.byCategory}</h2>
          {categories.campaigns.length === 0 ? <p className="muted">{t.chartEmpty}</p> : (
            <div className="an-two">
              <div>
                <p className="small muted an-sub">{t.campaignsLabel}</p>
                <BarChart rows={categories.campaigns} ariaLabel={`${t.byCategory}: ${t.campaignsLabel}`} />
              </div>
              <div>
                <p className="small muted an-sub">{t.volumeLabel}</p>
                <BarChart rows={categories.volume} ariaLabel={`${t.byCategory}: ${t.volumeLabel}`} />
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="card an-card" aria-labelledby="an-activity">
        <h2 id="an-activity">{t.activity}</h2>
        <p className="small muted">{t.activityLead}</p>
        {data.activity.length === 0 ? (
          <div className="empty">
            <img src="/brand/isotipo-gradient.png" alt="" width={56} height={46} />
            <p className="muted">{t.activityEmpty}</p>
          </div>
        ) : (
          <div className="an-table-wrap">
            <table className="an-table">
              <thead>
                <tr><th>{t.colAction}</th><th>{t.colCampaign}</th><th>{t.colAmount}</th><th>{t.colDate}</th><th>{t.colTx}</th></tr>
              </thead>
              <tbody>
                {data.activity.map((row) => (
                  <tr key={row.hash}>
                    <td>{t.ops[row.operation] ?? row.operation}</td>
                    <td><a href={`/c/${row.campaignSlug}`}>{row.campaignTitle}</a></td>
                    <td className="mono">{row.amountUsdc ? `$${usd.format(Number(row.amountUsdc))}` : "-"}</td>
                    <td><LocalDate iso={row.createdAt} locale={locale} time /></td>
                    <td><a className="hash" href={row.explorerUrl} target="_blank" rel="noopener noreferrer" title={t.viewTx}>{row.hash.slice(0, 4)}…{row.hash.slice(-4)}</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card an-card" aria-labelledby="an-oracles">
        <h2 id="an-oracles">{o.sectionTitle}</h2>
        <p className="small muted">{o.sectionLead}</p>
        <dl className="an-net an-oracle-contracts">
          <div>
            <dt>{o.contractCex}</dt>
            <dd><a className="hash an-contract" href={prices.cexExplorerUrl} target="_blank" rel="noopener noreferrer" title={prices.cexContractId}>{shortAddress(prices.cexContractId)}</a></dd>
          </div>
          <div>
            <dt>{o.contractFx}</dt>
            <dd><a className="hash an-contract" href={prices.fxExplorerUrl} target="_blank" rel="noopener noreferrer" title={prices.fxContractId}>{shortAddress(prices.fxContractId)}</a></dd>
          </div>
        </dl>
        {prices.available ? (
          <div className="an-table-wrap">
            <table className="an-table">
              <thead>
                <tr><th>{o.colAsset}</th><th>{o.colRate}</th><th>{o.colTwap}</th><th>{o.colStatus}</th><th>{o.colUpdated}</th></tr>
              </thead>
              <tbody>
                {feedRows.map(({ symbol, feed }) => (
                  <tr key={symbol}>
                    <td>{symbol}</td>
                    {feed ? (
                      <>
                        <td className="mono">{rate.format(feed.price)}</td>
                        <td className="mono">{rate.format(feed.twap)}</td>
                        <td>
                          <span className={`chip ${feed.stale ? "pending" : feed.volatile ? "pending" : "funded"}`}>{feed.stale ? o.statusStale : feed.volatile ? o.statusVolatile : o.statusFresh}</span>
                          <span className="small muted"> {o.deviation.replace("{bps}", String(feed.deviationBps))}</span>
                        </td>
                        <td><LocalDate iso={new Date(feed.timestamp * 1000).toISOString()} locale={locale} time /></td>
                      </>
                    ) : (
                      <td colSpan={4} className="muted">-</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{o.unavailable}</p>
        )}
        <p className="fine">{o.twapNote}</p>
      </section>

      <section className="card an-card" aria-labelledby="an-net">
        <h2 id="an-net">{t.network}</h2>
        <dl className="an-net">
          <div><dt>{t.networkLabel}</dt><dd><span className={`chip ${network.name === "testnet" ? "testnet" : "funded"}`}>Stellar</span></dd></div>
          <div>
            <dt>{t.reflector}</dt>
            <dd>
              <a className="hash" href={prices.cexExplorerUrl} target="_blank" rel="noopener noreferrer">{shortAddress(prices.cexContractId)}</a>
              <span className="small muted"> {t.reflectorNote}</span>
            </dd>
          </div>
          <div>
            <dt>{t.escrows}</dt>
            <dd>
              {data.escrowContracts.length === 0 ? <span className="muted">{t.escrowsEmpty}</span> : (
                <>
                  <span className="small muted">{t.escrowsNote} </span>
                  {data.escrowContracts.map((id) => (
                    <a key={id} className="hash an-contract" href={explorerContractUrl(id, network.explorerUrl)} target="_blank" rel="noopener noreferrer">{shortAddress(id)}</a>
                  ))}
                </>
              )}
            </dd>
          </div>
        </dl>
        <p><a href="/docs">{t.docsLink}</a></p>
      </section>
    </main>
  );
}
