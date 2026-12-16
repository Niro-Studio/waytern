import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { liveProbe } from "@/lib/domain/live";
import { loadCampaign } from "@/lib/domain/queries";
import { STATUS_LABEL, formatUtc } from "@/lib/format";
import { shortAddress } from "@/lib/stellar/addresses";

export const dynamic = "force-dynamic";

export default async function CampaignPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const campaign = await loadCampaign(getDb(), slug, liveProbe());
  if (!campaign) notFound();
  const recentFund = campaign.activity.find((item) => item.operation === "fund" && item.status === "verified");
  const fundedJustNow = recentFund
    ? Date.now() - new Date(recentFund.createdAt).getTime() < 15 * 60 * 1000
    : false;
  const funded = campaign.progress.fundedSpots === campaign.progress.totalSpots && campaign.progress.totalSpots > 0;

  return (
    <main className="campaign">
      <header className="campaign-head">
        <div className="pills">
          {campaign.isExample ? <span className="pill example">Example · testnet</span> : <span className="pill">{campaign.network}</span>}
          {funded ? <span className="badge">Funded</span> : null}
        </div>
        {campaign.isExample ? (
          <p className="error">Example data. This is not a real traveler, not a real registration, and not a measured fundraising total.</p>
        ) : null}
        <h1>{campaign.eventName}</h1>
        <p className="muted">
          {campaign.builderName} · <span className="mono" title={campaign.builderAddress}>{shortAddress(campaign.builderAddress)}</span> · {campaign.location}
        </p>
        <p>{campaign.purpose}</p>
        <p>
          <a href={campaign.eventUrl}>Event</a>
          {" · "}
          <a href={campaign.evidenceUrl}>Eligibility evidence</a>
          {" · deadline "}
          {formatUtc(campaign.deadline)}
        </p>
      </header>
      <section className="card">
        <p className="amount">{campaign.progress.raised} of {campaign.progress.total} USDC</p>
        <div className="progress" role="img" aria-label={`${campaign.progress.raised} of ${campaign.progress.total} USDC`}>
          <span style={{ width: `${Math.min(campaign.progress.percent, 100)}%` }} />
        </div>
        <p>
          {campaign.progress.available}/{campaign.progress.totalSpots} spots left
          {" · "}
          stated budget <span className="amount">{campaign.budgetUsdc} USDC</span>
          {" · "}
          stated missing <span className="amount">{campaign.missingAmountUsdc} USDC</span>
        </p>
        {recentFund ? (
          <p>
            {fundedJustNow ? "Just funded" : "Latest fund"}: {recentFund.spotName} · <span className="amount">{recentFund.amountUsdc} USDC</span> ·{" "}
            <a className="hash" href={recentFund.explorerUrl}>{recentFund.hash.slice(0, 10)}…</a>
          </p>
        ) : (
          <p className="muted">No funded spots yet.</p>
        )}
      </section>
      {campaign.warning ? <p className="error">{campaign.warning}</p> : null}
      <section className="section">
        <h2>Spots</h2>
        <div className="spot-grid">
          {campaign.spots.map((spot, index) => {
            const settled = spot.status === "funded" || spot.status === "approved" || spot.status === "disbursed";
            return (
              <article className={settled ? "sticker settled" : "sticker"} key={spot.id}>
                <p className="sticker-label">Spot {String(index + 1).padStart(2, "0")} · {spot.name}</p>
                <strong>{spot.name}</strong>
                <p className="amount">{spot.priceUsdc} USDC</p>
                <p className="muted">{spot.perk}</p>
                <div className="sticker-foot">
                  <span className="pill">{STATUS_LABEL[spot.status] ?? spot.status}</span>
                  <a className="button" href={`/c/${campaign.slug}/spots/${spot.id}`}>
                    {spot.status === "available" ? "Sponsor" : "View"}
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <section className="card">
        <h2>Activity</h2>
        {campaign.activity.length === 0 ? <p className="muted">No sponsorships yet.</p> : null}
        <ul className="activity">
          {campaign.activity.map((item) => (
            <li key={item.hash}>
              {item.spotName} · {item.operation} · {item.status}
              {item.amountUsdc ? <span className="amount"> · {item.amountUsdc} USDC</span> : null}
              {" · "}
              <a className="hash" href={item.explorerUrl}>{item.hash.slice(0, 10)}…{item.hash.slice(-4)}</a>
              {" · "}
              {formatUtc(item.createdAt)}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
