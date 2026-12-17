import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ShareLinks } from "@/components/ShareLinks";
import { ShareButton } from "@/components/ShareButton";
import { FundChoice } from "@/components/FundChoice";
import { SponsorSurface, SurfacePreviewProvider } from "@/components/SponsorSurface";
import { SponsorsWall } from "@/components/SponsorsWall";
import { SpotDesk } from "@/components/SpotDesk";
import { CategoryIcon, DocI, LinkI, LockI, PinI, ProofIcon, ShieldI, CalendarI } from "@/components/Icons2";
import { SpotIcon } from "@/components/icons";
import { explorerAccountUrl, getNetwork, isEscrowConfigured } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { campaigns } from "@/lib/db/schema";
import { liveProbe } from "@/lib/domain/live";
import { loadCampaign } from "@/lib/domain/queries";
import { isTravel, type ProofType } from "@/lib/categories";
import { CountUp } from "@/components/landing/motion";
import { LocalDate } from "@/components/LocalDate";
import { XlmEquivalent } from "@/components/XlmEquivalent";
import { ProgressRing, SegmentedBar } from "@/components/ProgressVisual";
import { DICT, LOCALE } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { APP } from "@/lib/i18n-app";
import { closesOn, initials, purposeParagraphs, relativeTime, routeParts } from "@/lib/present";
import { milestoneTone } from "@/lib/domain/milestones";
import { shortAddress } from "@/lib/stellar/addresses";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const t = APP[await getLang()].campaign;
  const [row] = await getDb()
    .select({ title: campaigns.title, purpose: campaigns.purpose, isExample: campaigns.isExample })
    .from(campaigns)
    .where(eq(campaigns.slug, slug))
    .limit(1);
  if (!row) return { title: t.notFoundTitle, description: t.notFoundBody };
  const description = row.isExample ? t.exampleNote : row.purpose;
  const fullTitle = `${row.title} · Waytern`;
  return {
    title: row.title,
    description,
    openGraph: { title: fullTitle, description },
    twitter: { card: "summary_large_image", title: fullTitle, description },
  };
}

export default async function CampaignPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ spot?: string }>;
}) {
  const { slug } = await params;
  const { spot: spotQuery } = await searchParams;
  const lang = await getLang();
  const t = APP[lang].campaign;
  const common = DICT[lang].common;
  const locale = LOCALE[lang];
  const campaign = await loadCampaign(getDb(), slug, liveProbe());
  if (!campaign) notFound();
  const network = getNetwork();
  const travel = isTravel(campaign.category);
  const route = routeParts(campaign.location ?? "");
  const selected = campaign.spots.find((spot) => spot.id === spotQuery)
    ?? campaign.spots.find((spot) => spot.status === "available")
    ?? campaign.spots[0];
  const shareUrl = `${siteUrl()}/c/${campaign.slug}`;
  const word = travel ? t.spot : t.milestone;
  const proofs = APP[lang].create.proofs;
  const cancelled = campaign.status === "cancelled";

  return (
    <SurfacePreviewProvider>
    <main className="ap cp">
      <div className="crumb"><a href="/campaigns">{t.crumb}</a> / {campaign.title}</div>

      {cancelled ? (
        <div className="cancel-banner" role="status">
          <b>{APP[lang].manage.cancelledBanner}</b>
          <span>{APP[lang].manage.cancelledBody}</span>
        </div>
      ) : null}

      <section className="cp-panel">
        <div className="cp-grain" aria-hidden="true" />
        <div className="cp-panel-in">
          {travel && route.to ? (
            <div className="cp-route">
              <span className="cp-ic"><CategoryIcon category={campaign.category} size={28} /></span>
              <div className="cp-route-line"><b>{route.from}</b><i /><CategoryIcon category="travel_to_event" size={20} /><i /><b>{route.to}</b></div>
            </div>
          ) : (
            <div className="cp-route">
              <span className="cp-ic"><CategoryIcon category={campaign.category} size={28} /></span>
              <div>
                <div className="cp-cat">{common.categories[campaign.category]}</div>
                <h1 className="cp-h1">{campaign.title}</h1>
              </div>
            </div>
          )}
          {travel && route.to ? <h1 className="cp-h1">{campaign.title}</h1> : null}
          <div className="cp-chips">
            <span className="cp-chip">{common.types[campaign.campaignType]}</span>
            {campaign.isExample ? <span className="cp-chip">{t.exampleData}</span> : null}
            <span className="cp-chip">{network.name === "testnet" ? t.testnetUsdc : campaign.network}</span>
            <span className="cp-chip">{campaign.deadline ? `${t.closes} ${closesOn(campaign.deadline, locale)}` : t.open}</span>
          </div>
          <ShareButton url={shareUrl} title={campaign.title} />
          <div className="cp-who">
            <span className="avatar">{initials(campaign.builderName)}</span>
            <div>
              {campaign.builderHasProfile ? <a href={`/u/${campaign.builderAddress}`}><b>{campaign.builderName}</b></a> : <b>{campaign.builderName}</b>}
              <div>{campaign.location ? `${campaign.location} · ` : ""}<a className="hash" href={explorerAccountUrl(campaign.builderAddress)} title={campaign.builderAddress}>{shortAddress(campaign.builderAddress)}</a></div>
            </div>
          </div>
          <dl className="cp-facts">
            {travel ? <div><dt>{t.event}</dt><dd>{campaign.eventName}</dd></div> : <div><dt>{t.category}</dt><dd>{common.categories[campaign.category]}</dd></div>}
            {campaign.deadline ? <div><dt>{t.deadline}</dt><dd><LocalDate iso={campaign.deadline} locale={locale} /></dd></div> : null}
            <div><dt>{t.escrow}</dt><dd>{t.escrowValue}</dd></div>
          </dl>
        </div>
      </section>

      {campaign.isExample ? <p className="info" style={{ marginTop: 18 }}>{t.exampleNote}</p> : null}

      <div className="prog cp-prog">
        <div className="pv-top">
          <ProgressRing
            percent={campaign.progress.percent}
            label={t.ringLabel.replace("{p}", String(Math.round(campaign.progress.percent)))}
            locale={locale}
          />
          <div className="pv-amount">
            <span className="big">
              <CountUp value={Number(campaign.progress.raised)} prefix="$" decimals={2} locale={locale} />{" "}
              <span>{t.of} <CountUp value={Number(campaign.progress.total)} prefix="$" decimals={2} locale={locale} /> USDC</span>
            </span>
            {network.name === "testnet" ? <XlmEquivalent usdc={campaign.progress.raised} /> : null}
            <span className="mono small muted">
              {(travel ? t.spotsFunded : t.milestonesFunded).replace("{a}", String(campaign.progress.fundedSpots)).replace("{b}", String(campaign.progress.totalSpots))}
            </span>
          </div>
        </div>
        <SegmentedBar
          segments={campaign.spots.map((spot) => ({
            name: spot.name,
            amount: spot.priceUsdc,
            filled: ["funded", "approved", "disbursed"].includes(spot.status),
          }))}
          fundedLabel={t.legendFunded}
          openLabel={t.legendOpen}
        />
        {travel ? (
          <p className="small muted" style={{ marginTop: 10 }}>
            {t.stated.replace("{budget}", campaign.budgetUsdc).replace("{missing}", campaign.missingAmountUsdc)}
          </p>
        ) : null}
      </div>

      {campaign.sponsorSurface && !cancelled ? (
        <SponsorSurface
          slug={campaign.slug}
          surface={campaign.sponsorSurface}
          selectedId={selected?.id ?? null}
          spots={campaign.spots.map((spot) => ({
            id: spot.id,
            name: spot.name,
            priceUsdc: spot.priceUsdc,
            status: spot.status,
            sponsor: spot.sponsorship ? { name: spot.sponsorship.sponsorName, logoUrl: spot.sponsorship.sponsorLogoUrl, address: spot.sponsorship.sponsorAddress } : null,
          }))}
        />
      ) : null}

      <div className="slots cp-slots">
        {campaign.spots.map((spot, index) => {
          const tone = milestoneTone(spot.milestone);
          const tx = spot.transactions.find((item) => item.status === "verified") ?? spot.transactions[0];
          const proof = (spot.proofType ?? null) as ProofType | null;
          return (
            <article className={`slot ${tone}${selected?.id === spot.id ? " sel" : ""}`} key={spot.id}>
              <div className="top">
                <span className="ic">{travel ? <SpotIcon name={spot.name} /> : proof ? <ProofIcon proof={proof} size={20} /> : <DocI size={20} />}</span>
                <span className={`chip ${tone}`}>{t.ms[spot.milestone] ?? spot.status}</span>
              </div>
              <div className="lab">{word} {String(index + 1).padStart(2, "0")}{travel ? ` · ${spot.name}` : ""}</div>
              <h3>{travel ? spot.covers : spot.name}</h3>
              <div className="amt">${spot.priceUsdc} USDC</div>
              <div className="bot">
                {travel ? (
                  <p className="gets">{t.sponsorGets} {spot.sponsorGets}</p>
                ) : (
                  <p className="gets">
                    {spot.releaseCondition}
                    {proof ? <span className="proof-tag"> · {proofs[proof]}</span> : null}
                  </p>
                )}
                {tone === "funded" ? <span className="small">{travel ? t.heldUntilProof : t.heldUntilProofOther}</span> : null}
                {tone === "released" ? <span className="small">{t.released}</span> : null}
                {tx ? <a className="tx hash" href={tx.explorerUrl} target="_blank" rel="noreferrer" title={t.explorerLink}>{tx.hash.slice(0, 4)}…{tx.hash.slice(-4)}</a> : null}
                {cancelled ? null : spot.status === "available" || spot.status === "pending" ? (
                  <a className="btn primary sm block" href={`/c/${campaign.slug}?spot=${spot.id}#sponsor`}>{travel ? t.sponsorSpot : t.sponsorMilestone}</a>
                ) : (
                  <a className="btn secondary sm block" href={`/c/${campaign.slug}/spots/${spot.id}`}>{travel ? t.viewSpot : t.viewMilestone}</a>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <SponsorsWall entries={campaign.wall} explorerBase={network.explorerUrl} isExample={campaign.isExample} />

      {campaign.warning ? <p className="form-error" style={{ marginTop: 20 }}>{campaign.warning}</p> : null}

      <div className="layout">
        <div>
          <div className="block">
            <h2>{travel ? t.why : t.aboutOther}</h2>
            {purposeParagraphs(campaign.purpose).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            <div className="facts">
              {travel && campaign.eventUrl ? (
                <div className="fact">
                  <span className="fact-ic"><LinkI size={20} /></span>
                  <div className="k">{t.eventSite}</div>
                  <div className="v"><a href={campaign.eventUrl}>{t.openEventSite}</a></div>
                </div>
              ) : null}
              {travel && campaign.evidenceUrl ? (
                <div className="fact">
                  <span className="fact-ic"><ShieldI size={20} /></span>
                  <div className="k">{t.eligibility}</div>
                  <div className="v"><a href={campaign.evidenceUrl}>{t.publicEvidence}</a></div>
                </div>
              ) : null}
              {travel && campaign.releaseCondition ? (
                <div className="fact">
                  <span className="fact-ic"><DocI size={20} /></span>
                  <div className="k">{t.proofRequired}</div>
                  <div className="v">{campaign.releaseCondition}</div>
                </div>
              ) : null}
              {!travel && campaign.location ? (
                <div className="fact">
                  <span className="fact-ic"><PinI size={20} /></span>
                  <div className="k">{APP[lang].create.location.replace(" (optional)", "").replace(" (opcional)", "")}</div>
                  <div className="v">{campaign.location}</div>
                </div>
              ) : null}
              {!travel && campaign.deadline ? (
                <div className="fact">
                  <span className="fact-ic"><CalendarI size={20} /></span>
                  <div className="k">{t.deadline}</div>
                  <div className="v"><LocalDate iso={campaign.deadline} locale={locale} /></div>
                </div>
              ) : null}
              <div className="fact">
                <span className="fact-ic"><LockI size={20} /></span>
                <div className="k">{travel ? t.ifCancelled : t.ifNotMet}</div>
                <div className="v">{travel ? t.ifCancelledBody : t.ifNotMetBody}</div>
              </div>
            </div>
          </div>
          <div className="block">
            <h2>{t.moneyTitle}</h2>
            <p>{(travel ? t.moneyBody : t.moneyBodyOther).replace("{network}", network.name)}</p>
          </div>
          <div className="block">
            <h2>{t.activity} {campaign.isExample ? <span className="chip example">{t.example}</span> : null}</h2>
            {campaign.activity.length === 0 ? <p className="muted">{t.noActivity}</p> : (
              <div className="feed">
                {campaign.activity.map((item) => (
                  <div className="r" key={item.hash}>
                    <span className="avatar">{initials(item.spotName)}</span>
                    <div className="t">
                      <b>{item.spotName}</b> {item.operation}
                      {item.amountUsdc ? <> · ${item.amountUsdc}</> : null}
                      {" · "}{item.status}
                    </div>
                    <a className="hash" href={item.explorerUrl}>{item.hash.slice(0, 4)}…{item.hash.slice(-4)}</a>
                    <span className="ago">{relativeTime(item.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
            <p className="fine">{t.activityNote}</p>
          </div>
        </div>
        <aside className="side" id="sponsor">
          {selected && !cancelled ? (
            <FundChoice
              campaign={campaign}
              escrowConfigured={isEscrowConfigured()}
              network={{ name: network.name, passphrase: network.passphrase, usdcCode: network.usdcCode, usdcIssuer: network.usdcIssuer }}
            >
              <SpotDesk
                campaign={campaign}
                spot={selected}
                escrowConfigured={isEscrowConfigured()}
                network={{ name: network.name, passphrase: network.passphrase, usdcCode: network.usdcCode, usdcIssuer: network.usdcIssuer }}
              />
            </FundChoice>
          ) : null}
          <ShareLinks url={shareUrl} text={campaign.title} />
        </aside>
      </div>
    </main>
    </SurfacePreviewProvider>
  );
}
