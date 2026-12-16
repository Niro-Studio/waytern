import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SpotDesk } from "@/components/SpotDesk";
import { ShareLinks } from "@/components/ShareLinks";
import { PlaneIcon, SpotIcon } from "@/components/icons";
import { explorerAccountUrl, getNetwork, isEscrowConfigured } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { campaigns } from "@/lib/db/schema";
import { liveProbe } from "@/lib/domain/live";
import { loadCampaign } from "@/lib/domain/queries";
import { formatUtc } from "@/lib/format";
import { closesOn, initials, purposeParagraphs, relativeTime, routeParts, spotLabel, spotTone } from "@/lib/present";
import { shortAddress } from "@/lib/stellar/addresses";
import { siteUrl } from "@/lib/site";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const [row] = await getDb()
    .select({ eventName: campaigns.eventName, purpose: campaigns.purpose, isExample: campaigns.isExample })
    .from(campaigns)
    .where(eq(campaigns.slug, slug))
    .limit(1);
  if (!row) {
    return { title: "This trip doesn't exist.", description: "The link may be wrong or the campaign was removed." };
  }
  const description = row.isExample
    ? "Example data. This is not a real traveler, not a real registration, and not a measured fundraising total."
    : row.purpose;
  const fullTitle = `${row.eventName} · Waytern`;
  return {
    title: row.eventName,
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
  const campaign = await loadCampaign(getDb(), slug, liveProbe());
  if (!campaign) notFound();
  const network = getNetwork();
  const route = routeParts(campaign.location);
  const selected = campaign.spots.find((spot) => spot.id === spotQuery)
    ?? campaign.spots.find((spot) => spot.status === "available")
    ?? campaign.spots[0];
  const shareUrl = `${siteUrl()}/c/${campaign.slug}`;
  const listedSponsors = campaign.spots.filter(
    (spot): spot is typeof spot & { sponsorship: NonNullable<(typeof spot)["sponsorship"]> } =>
      Boolean(spot.sponsorship) && ["funded", "approved", "disbursed"].includes(spot.status),
  );

  return (
    <main>
      <div className="crumb"><a href="/#campaigns">Campaigns</a> / {campaign.eventName}</div>
      <header className="camp-head">
        <div className="who">
          <span className="avatar">{initials(campaign.builderName)}</span>
          <div style={{ textAlign: "left" }}>
            <b>{campaign.builderName}</b>
            <div className="small muted">{campaign.location} · <a className="hash" href={explorerAccountUrl(campaign.builderAddress)} title={campaign.builderAddress}>{shortAddress(campaign.builderAddress)}</a></div>
          </div>
        </div>
        <h1 className="campaign-title">{campaign.eventName}</h1>
        <div className="meta">
          {campaign.isExample ? <span className="chip example">Example data</span> : null}
          <span className="chip testnet"><span className="dot" />{network.name === "testnet" ? "Testnet USDC" : campaign.network}</span>
          <span className="chip available">Closes {closesOn(campaign.deadline)}</span>
        </div>
        {campaign.isExample ? (
          <p className="form-error" style={{ maxWidth: 640, margin: "18px auto 0" }}>
            Example data. This is not a real traveler, not a real registration, and not a measured fundraising total.
          </p>
        ) : null}
        <div className="prog">
          <div className="row">
            <span className="big">${campaign.progress.raised} <span>of ${campaign.progress.total} USDC</span></span>
            <span className="mono small muted">{campaign.progress.fundedSpots} of {campaign.progress.totalSpots} spots funded</span>
          </div>
          <div className="bar lg" role="img" aria-label={`${campaign.progress.raised} of ${campaign.progress.total} USDC`}>
            <i style={{ width: `${Math.min(campaign.progress.percent, 100)}%` }} />
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>
            Stated budget ${campaign.budgetUsdc} USDC · stated missing ${campaign.missingAmountUsdc} USDC
          </p>
        </div>
      </header>

      <div className="pass">
        <div className="stub">
          <div>
            <div className="k">Route</div>
            <div className="route">
              {route.from}
              {route.to ? <><PlaneIcon />{route.to}</> : null}
            </div>
          </div>
          <div>
            <div className="k">Event</div>
            <div className="v">{campaign.eventName}</div>
          </div>
          <div>
            <div className="k">Deadline</div>
            <div className="v">{formatUtc(campaign.deadline)}</div>
          </div>
          <div>
            <div className="k">Escrow</div>
            <div className="v">Trustless Work · Stellar</div>
          </div>
        </div>
        <div className="slots">
          {campaign.spots.map((spot, index) => {
            const tone = spotTone(spot.status);
            const tx = spot.transactions.find((item) => item.status === "verified") ?? spot.transactions[0];
            return (
              <article className={`slot ${tone}${selected?.id === spot.id ? " sel" : ""}`} key={spot.id}>
                <div className="top">
                  <span className="ic"><SpotIcon name={spot.name} /></span>
                  <span className={`chip ${tone}`}>{spotLabel(spot.status)}</span>
                </div>
                <div className="lab">SPOT {String(index + 1).padStart(2, "0")} · {spot.name}</div>
                <h3>{spot.covers}</h3>
                <div className="amt">${spot.priceUsdc} USDC</div>
                <div className="bot">
                  <p className="gets">Sponsor gets: {spot.sponsorGets}</p>
                  {tone === "funded" ? <span className="small">Held in escrow until proof of the trip</span> : null}
                  {tone === "released" ? <span className="small">Released</span> : null}
                  {tx ? <a className="tx hash" href={tx.explorerUrl}>{tx.hash.slice(0, 4)}…{tx.hash.slice(-4)}</a> : null}
                  {spot.status === "available" || spot.status === "pending" ? (
                    <a className="btn primary sm block" href={`/c/${campaign.slug}?spot=${spot.id}#sponsor`}>Sponsor this spot</a>
                  ) : (
                    <a className="btn secondary sm block" href={`/c/${campaign.slug}/spots/${spot.id}`}>View spot</a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <section className="sponsors">
        <h2>Sponsors {campaign.isExample ? <span className="chip example">Example</span> : null}</h2>
        {listedSponsors.length === 0 ? (
          <p className="muted">A sponsor&apos;s name and link appear here after a spot is funded.</p>
        ) : (
          <div className="sponsor-strip">
            {listedSponsors.map((spot) => {
              const sponsorship = spot.sponsorship;
              const name = sponsorship.sponsorName?.trim() || shortAddress(sponsorship.sponsorAddress);
              const href = sponsorship.sponsorUrl || explorerAccountUrl(sponsorship.sponsorAddress);
              return (
                <a
                  className="sponsor-chip"
                  href={href}
                  key={spot.id}
                  {...(sponsorship.sponsorUrl ? { target: "_blank", rel: "noreferrer" } : {})}
                >
                  {sponsorship.sponsorLogoUrl ? <img src={sponsorship.sponsorLogoUrl} alt="" /> : <span className="avatar">{initials(name)}</span>}
                  <span>
                    <b className={sponsorship.sponsorUrl ? undefined : "hash"}>{name}</b>
                    <span>{spot.covers}</span>
                  </span>
                </a>
              );
            })}
          </div>
        )}
      </section>

      {campaign.warning ? <p className="form-error" style={{ marginTop: 20 }}>{campaign.warning}</p> : null}

      <div className="layout">
        <div>
          <div className="block">
            <h2>Why this trip</h2>
            {purposeParagraphs(campaign.purpose).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            <div className="facts">
              <div className="fact">
                <div className="k">Event site</div>
                <div className="v"><a href={campaign.eventUrl}>Open event site</a></div>
              </div>
              <div className="fact">
                <div className="k">Eligibility</div>
                <div className="v"><a href={campaign.evidenceUrl}>Public evidence link</a></div>
              </div>
              <div className="fact">
                <div className="k">Proof required</div>
                <div className="v">{campaign.releaseCondition}</div>
              </div>
              <div className="fact">
                <div className="k">If the trip is cancelled</div>
                <div className="v">USDC stays in escrow until the sponsor signs. Waytern cannot refund it.</div>
              </div>
            </div>
          </div>
          <div className="block">
            <h2>How the money moves</h2>
            <p>Each spot is its own milestone in an escrow contract on Stellar {network.name}. Waytern never holds the USDC. When the builder shows proof of the trip (a booking, ticket or event acceptance) and the sponsor approves it, only that spot is released.</p>
          </div>
          <div className="block">
            <h2>Activity {campaign.isExample ? <span className="chip example">Example</span> : null}</h2>
            {campaign.activity.length === 0 ? <p className="muted">No on-chain events yet.</p> : (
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
            <p className="fine">Only on-chain events appear here. Each row links to Stellar Expert.</p>
          </div>
        </div>
        <aside className="side" id="sponsor">
          {selected ? (
            <SpotDesk
              campaign={campaign}
              spot={selected}
              escrowConfigured={isEscrowConfigured()}
              network={{
                name: network.name,
                passphrase: network.passphrase,
                usdcCode: network.usdcCode,
                usdcIssuer: network.usdcIssuer,
              }}
            />
          ) : null}
          <ShareLinks url={shareUrl} text={campaign.eventName} />
        </aside>
      </div>
    </main>
  );
}
