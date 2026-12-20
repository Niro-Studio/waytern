import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ShareButton } from "@/components/ShareButton";
import { CurrencyProvider, CurrencySwitcher, Price } from "@/components/CurrencyContext";
import { SponsorSurface, SurfacePreviewProvider } from "@/components/SponsorSurface";
import { SponsorsWall } from "@/components/SponsorsWall";
import { SelectedSpotDesk, SpotSelectionProvider, SpotSlot } from "@/components/SpotSelection";
import { Avatar, SocialPills } from "@/components/Person";
import { CategoryIcon, DocI, LinkI, LockI, PinI, ProofIcon, ShieldI, CalendarI } from "@/components/Icons2";
import { SpotIcon } from "@/components/icons";
import { explorerContractUrl, getNetwork, isEscrowConfigured, networkPreset } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { campaigns } from "@/lib/db/schema";
import { getCampaignFxSnapshot } from "@/lib/domain/fx-snapshots";
import { liveProbe } from "@/lib/domain/live";
import { loadCampaign } from "@/lib/domain/queries";
import { isTravel, type ProofType } from "@/lib/categories";
import { CountUp } from "@/components/landing/motion";
import { LocalDate } from "@/components/LocalDate";
import { CampaignTabs } from "@/components/CampaignTabs";
import { CampaignAttachments, CampaignGallery, CampaignVideo } from "@/components/CampaignStory";
import { campaignCoverSrc } from "@/lib/campaign-banner";
import { SpotPickButton } from "@/components/SpotPickButton";
import { OnChainBadges } from "@/components/OnChainBadges";
import { getRegistryReputation } from "@/lib/stellar/waytern-registry";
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
  const creatorReputation = await getRegistryReputation(campaign.builderAddress);
  const fxSnapshot = await getCampaignFxSnapshot(getDb(), campaign.id).catch(() => null);
  const o = APP[lang].oracle;
  const travel = isTravel(campaign.category);
  const route = routeParts(campaign.location ?? "");
  const selected = campaign.spots.find((spot) => spot.id === spotQuery)
    ?? campaign.spots.find((spot) => spot.status === "available")
    ?? campaign.spots[0];
  const shareUrl = `${siteUrl()}/c/${campaign.slug}`;
  const word = travel ? t.spot : t.milestone;
  const proofs = APP[lang].create.proofs;
  const cancelled = campaign.status === "cancelled";
  const d = APP[lang].desk;
  const percent = Math.max(0, Math.min(100, campaign.progress.percent));
  const cover = campaignCoverSrc(campaign.coverUrl);

  const spotsPanel = (
    <div className="slots cp-slots">
      {campaign.spots.map((spot, index) => {
        const tone = milestoneTone(spot.milestone);
        const tx = spot.transactions.find((item) => item.status === "verified") ?? spot.transactions[0];
        const proof = (spot.proofTypes[0] ?? null) as ProofType | null;
        return (
          <SpotSlot className={`slot ${tone}`} spotId={spot.id} key={spot.id}>
            <div className="top">
              <span className="ic">{travel ? <SpotIcon name={spot.name} /> : proof ? <ProofIcon proof={proof} size={20} /> : <DocI size={20} />}</span>
              <span className={`chip ${tone}`}>{t.ms[spot.milestone] ?? spot.status}</span>
            </div>
            <div className="lab">{word} {String(index + 1).padStart(2, "0")}{travel ? ` · ${spot.name}` : ""}</div>
            <h3>{travel ? spot.covers : spot.name}</h3>
            <div className="amt"><Price usdc={spot.priceUsdc} /></div>
            <div className="bot">
              {travel ? (
                <p className="gets">{t.sponsorGets} {spot.sponsorGets}</p>
              ) : (
                <p className="gets">
                  {spot.releaseCondition}
                  {spot.proofTypes.length > 0 ? <span className="proof-tag"> · {spot.proofTypes.map((item) => proofs[item]).join(", ")}</span> : null}
                </p>
              )}
              {tone === "funded" ? <span className="small">{travel ? t.heldUntilProof : t.heldUntilProofOther}</span> : null}
              {tone === "released" ? <span className="small">{t.released}</span> : null}
              {tx ? <a className="tx hash" href={tx.explorerUrl} target="_blank" rel="noopener noreferrer" title={t.explorerLink}>{tx.hash.slice(0, 4)}…{tx.hash.slice(-4)}</a> : null}
              {cancelled ? null : spot.status === "available" || spot.status === "pending" ? (
                <SpotPickButton slug={campaign.slug} spotId={spot.id} label={travel ? t.sponsorSpot : t.sponsorMilestone} />
              ) : (
                <a className="btn secondary sm block" href={`/c/${campaign.slug}/spots/${spot.id}`}>{travel ? t.viewSpot : t.viewMilestone}</a>
              )}
            </div>
          </SpotSlot>
        );
      })}
    </div>
  );

  const detailsPanel = (
    <div className="cp-details">
      <div className="block">
        <h2>{travel ? t.why : t.aboutOther}</h2>
        {purposeParagraphs(campaign.purpose).map((paragraph, index) => <p className="cs-p" key={index}>{paragraph}</p>)}
        {campaign.videoUrl ? <CampaignVideo url={campaign.videoUrl} /> : null}
        {campaign.galleryImages.length > 0 ? <CampaignGallery images={campaign.galleryImages} /> : null}
        {campaign.attachments.length > 0 ? <CampaignAttachments items={campaign.attachments} /> : null}
        <div className="facts">
          {travel && campaign.eventName ? (
            <div className="fact">
              <span className="fact-ic"><CalendarI size={20} /></span>
              <div className="k">{t.event}</div>
              <div className="v">{campaign.eventName}</div>
            </div>
          ) : null}
          {travel && campaign.eventUrl ? (
            <div className="fact">
              <span className="fact-ic"><LinkI size={20} /></span>
              <div className="k">{t.eventSite}</div>
              <div className="v"><a href={campaign.eventUrl} target="_blank" rel="noopener noreferrer">{t.openEventSite}</a></div>
            </div>
          ) : null}
          {travel && campaign.evidenceUrl ? (
            <div className="fact">
              <span className="fact-ic"><ShieldI size={20} /></span>
              <div className="k">{t.eligibility}</div>
              <div className="v"><a href={campaign.evidenceUrl} target="_blank" rel="noopener noreferrer">{t.publicEvidence}</a></div>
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
          {travel ? (
            <div className="fact">
              <span className="fact-ic"><DocI size={20} /></span>
              <div className="k">{t.budgetLabel}</div>
              <div className="v">{t.stated.replace("{budget}", campaign.budgetUsdc).replace("{missing}", campaign.missingAmountUsdc)}</div>
            </div>
          ) : null}
          <div className="fact">
            <span className="fact-ic"><LockI size={20} /></span>
            <div className="k">{t.escrow}</div>
            <div className="v">{t.escrowValue}</div>
          </div>
        </div>
      </div>
      <details className="cp-acc">
        <summary>{t.escrowAccordion}</summary>
        <div className="cp-acc-in">
          <h3>{travel ? t.ifCancelled : t.ifNotMet}</h3>
          <p>{travel ? t.ifCancelledBody : t.ifNotMetBody}</p>
          <h3>{t.moneyTitle}</h3>
          <p>{(travel ? t.moneyBody : t.moneyBodyOther).replace("{network}", network.name)}</p>
          {travel ? <p>{t.presenceNote}</p> : null}
        </div>
      </details>
    </div>
  );

  const allTransactions = campaign.spots.flatMap((spot) => spot.transactions.map((tx) => ({ spot: spot.name, tx })));
  const activityPanel = (
    <div className="cp-activity">
      <SponsorsWall entries={campaign.wall} explorerBase={network.explorerUrl} isExample={campaign.isExample} />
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
                <a className="hash" href={item.explorerUrl} target="_blank" rel="noopener noreferrer">{item.hash.slice(0, 4)}…{item.hash.slice(-4)}</a>
                <span className="ago">{relativeTime(item.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
        <p className="fine">{t.activityNote}</p>
      </div>
      <details className="cp-acc">
        <summary>{t.techAccordion}</summary>
        <div className="cp-acc-in">
          <dl>
            <dt>{d.network}</dt>
            <dd>{network.name}</dd>
            <dt>{d.issuer}</dt>
            <dd className="mono">{network.usdcIssuer}</dd>
            <dt>{d.destination}</dt>
            <dd className="mono">{campaign.builderAddress}</dd>
          </dl>
          {fxSnapshot ? (
            <>
              <h3>{o.snapshotTitle}</h3>
              <p className="small muted">{o.snapshotLead}</p>
              <dl>
                <dt>{o.snapshotCurrency}</dt>
                <dd>{fxSnapshot.currency}</dd>
                <dt>{o.snapshotRate}</dt>
                <dd className="mono">{o.snapshotRateValue.replace("{currency}", fxSnapshot.currency).replace("{rate}", String(Number(fxSnapshot.rate)))}</dd>
                {fxSnapshot.twap ? (
                  <>
                    <dt>{o.snapshotTwap}</dt>
                    <dd className="mono">{o.snapshotRateValue.replace("{currency}", fxSnapshot.currency).replace("{rate}", String(Number(fxSnapshot.twap)))}</dd>
                  </>
                ) : null}
                <dt>{o.snapshotTime}</dt>
                <dd><LocalDate iso={new Date(fxSnapshot.oracleTimestamp * 1000).toISOString()} locale={locale} time /></dd>
                <dt>{o.snapshotContract}</dt>
                <dd><a className="hash" href={explorerContractUrl(fxSnapshot.contractId, networkPreset(fxSnapshot.network === "mainnet" ? "mainnet" : "testnet").explorerUrl)} target="_blank" rel="noopener noreferrer">{shortAddress(fxSnapshot.contractId)}</a></dd>
              </dl>
            </>
          ) : null}
          <h3>{d.transactions}</h3>
          {allTransactions.length === 0 ? (
            <p className="muted">{d.noTransactions}</p>
          ) : (
            <ul className="activity">
              {allTransactions.map(({ spot, tx }) => (
                <li key={tx.hash}>
                  <span>{spot} · {tx.operation}</span>{" "}
                  <a className="hash" href={tx.explorerUrl} target="_blank" rel="noopener noreferrer" title={d.explorerTx}>{tx.hash.slice(0, 10)}…{tx.hash.slice(-6)}</a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </div>
  );

  return (
    <CurrencyProvider>
    <SpotSelectionProvider initialId={selected?.id ?? null}>
    <SurfacePreviewProvider>
    <main className="ap cp">
      <div className="crumb"><a href="/campaigns">{t.crumb}</a> / {campaign.title}</div>

      {cancelled ? (
        <div className="cancel-banner" role="status">
          <b>{APP[lang].manage.cancelledBanner}</b>
          <span>{APP[lang].manage.cancelledBody}</span>
        </div>
      ) : null}

      <section className={`cp-panel cp-compact${cover ? " has-cover" : ""}`}>
        {cover ? <img className="cp-panel-cover" src={cover} alt={t.bannerAlt.replace("{title}", campaign.title)} /> : null}
        <div className="cp-grain" aria-hidden="true" />
        <div className="cp-panel-in">
          <div className="cp-panel-copy">
            <div className="cp-cat-row">
            <span className="cp-ic"><CategoryIcon category={campaign.category} size={22} /></span>
            <span className="cp-cat">{common.categories[campaign.category]}</span>
            {travel && route.to ? <span className="cp-route-line"><b>{route.from}</b><i /><CategoryIcon category="travel_to_event" size={16} /><i /><b>{route.to}</b></span> : null}
          </div>
          <h1 className="cp-h1">{campaign.title}</h1>
          <div className="cp-chips">
            <span className="cp-chip">{common.types[campaign.campaignType]}</span>
            {campaign.isExample ? <span className="cp-chip">{t.exampleData}</span> : null}
            <span className="cp-chip">{network.name === "testnet" ? t.testnetUsdc : campaign.network}</span>
            <span className="cp-chip">{campaign.deadline ? `${t.closes} ${closesOn(campaign.deadline, locale)}` : t.open}</span>
          </div>
          <div className="cp-who">
            {campaign.builderHasProfile ? (
              <a className="cp-who-av" href={`/u/${campaign.builderAddress}`} aria-label={`${t.createdBy}: ${campaign.builder?.displayName ?? campaign.builderName}`}>
                <Avatar name={campaign.builder?.displayName ?? campaign.builderName} src={campaign.builder?.avatarUrl} />
              </a>
            ) : (
              <Avatar name={campaign.builderName} />
            )}
            <div>
              <span className="small muted">{t.createdBy}</span>{" "}
              {campaign.builderHasProfile ? <a href={`/u/${campaign.builderAddress}`}><b>{campaign.builder?.displayName ?? campaign.builderName}</b></a> : <b>{campaign.builderName}</b>}
              {campaign.location ? ` · ${campaign.location}` : ""}
              {campaign.builderHasProfile ? <> · <a className="small" href={`/u/${campaign.builderAddress}`}>{t.viewProfile}</a></> : null}
            </div>
          </div>
          <OnChainBadges data={creatorReputation} t={APP[lang].onchain} />
          {campaign.builder?.bio ? <p className="cp-bio">{campaign.builder.bio.length > 220 ? `${campaign.builder.bio.slice(0, 217).trimEnd()}...` : campaign.builder.bio}</p> : null}
          {campaign.builder ? <SocialPills links={campaign.builder.links} hint={t.opensNewTab} /> : null}
          </div>
          <ShareButton url={shareUrl} title={campaign.title} />
        </div>
      </section>

      {campaign.isExample ? <p className="info" style={{ marginTop: 18 }}>{t.exampleNote}</p> : null}

      <div className="cp-prog2">
        <div className="cp-prog2-line">
          <span className="big">
            <CountUp value={Number(campaign.progress.raised)} prefix="$" decimals={Number.isInteger(Number(campaign.progress.raised)) ? 0 : 2} locale={locale} />{" "}
            <span>{t.of} <CountUp value={Number(campaign.progress.total)} prefix="$" decimals={Number.isInteger(Number(campaign.progress.total)) ? 0 : 2} locale={locale} /></span>
          </span>
          <span className="mono small muted">
            · {(travel ? t.spotsFunded : t.milestonesFunded).replace("{a}", String(campaign.progress.fundedSpots)).replace("{b}", String(campaign.progress.totalSpots))}
          </span>
        </div>
        <div className="cp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} aria-label={t.ringLabel.replace("{p}", String(Math.round(percent)))}>
          <i style={{ width: `${percent}%` }} />
        </div>
      </div>

      {campaign.warning ? <p className="form-error" style={{ marginTop: 20 }}>{campaign.warning}</p> : null}

      <div className="cp-body">
        <div className="cp-main">
          {cancelled ? null : <CurrencySwitcher />}
          {campaign.sponsorSurface && !cancelled ? (
            <SponsorSurface
              slug={campaign.slug}
              surface={campaign.sponsorSurface}
              layout={campaign.surfaceLayout}
              spots={campaign.spots.map((spot) => ({
                id: spot.id,
                name: spot.name,
                priceUsdc: spot.priceUsdc,
                status: spot.status,
                sponsor: spot.sponsorship ? { name: spot.sponsorship.sponsorName, logoUrl: spot.sponsorship.sponsorLogoUrl, address: spot.sponsorship.sponsorAddress } : null,
              }))}
            />
          ) : null}
          <CampaignTabs travel={travel} spots={spotsPanel} details={detailsPanel} activity={activityPanel} />
        </div>
        <aside className="cp-aside" id="sponsor">
          {selected && !cancelled ? (
            <SelectedSpotDesk
              campaign={campaign}
              escrowConfigured={isEscrowConfigured()}
              network={{ name: network.name, passphrase: network.passphrase, usdcCode: network.usdcCode, usdcIssuer: network.usdcIssuer }}
            />
          ) : null}
        </aside>
      </div>
    </main>
    </SurfacePreviewProvider>
    </SpotSelectionProvider>
    </CurrencyProvider>
  );
}
