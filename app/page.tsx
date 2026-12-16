import { getDb } from "@/lib/db/client";
import { listCampaignCards, listHomeActivity } from "@/lib/domain/queries";
import { isAppError } from "@/lib/errors";
import { formatUtc } from "@/lib/format";
import { formatUsdc, toStroops } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let cards: Awaited<ReturnType<typeof listCampaignCards>> = [];
  let activity: Awaited<ReturnType<typeof listHomeActivity>> = [];
  let databaseError: string | null = null;
  try {
    const db = getDb();
    [cards, activity] = await Promise.all([listCampaignCards(db), listHomeActivity(db)]);
  } catch (error) {
    databaseError = isAppError(error) ? error.message : "The database is not available. Set DATABASE_URL, migrate, and seed.";
  }

  const raised = cards.reduce((sum, card) => sum + toStroops(card.progress.raised), 0n);
  const fundedSpots = cards.reduce((sum, card) => sum + card.progress.fundedSpots, 0);
  const justFunded = activity.filter((item) => item.operation === "fund");

  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          {raised > 0n ? (
            <p className="proof">{formatUsdc(raised)} USDC funded across {fundedSpots} {fundedSpots === 1 ? "spot" : "spots"}</p>
          ) : null}
          <h1>Get sponsored to your next hackathon</h1>
          <p className="lede">
            Sponsors fund flight, lodging and ticket.
            <br />
            USDC sits in escrow on Stellar.
            <br />
            Released only when the trip is real.
          </p>
          <p className="tagline">Help builders get there.</p>
          <div className="row actions">
            <a className="button" href="/campaigns/new">Create a campaign</a>
            <a className="button secondary" href="#campaigns">Browse campaigns</a>
          </div>
        </div>
        <div className="hero-art">
          <img
            src="/hero-tag.svg"
            alt="Waytern luggage tag with sponsor spots (example data)"
            width={1200}
            height={900}
          />
        </div>
      </section>

      {activity.length > 0 ? (
        <section className="section">
          <h2>Latest activity</h2>
          <ul className="activity">
            {activity.map((item) => (
              <li key={item.hash}>
                <a href={`/c/${item.campaignSlug}`}>{item.eventName}</a>
                {" · "}
                {item.spotName} · {item.operation}
                {item.amountUsdc ? <span className="amount"> · {item.amountUsdc} USDC</span> : null}
                {" · "}
                <a className="hash" href={item.explorerUrl}>{item.hash.slice(0, 10)}…</a>
                {" · "}
                {formatUtc(item.createdAt)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="section" id="campaigns">
        <h2>Campaigns</h2>
        {databaseError ? <p className="error">{databaseError}</p> : null}
        {!databaseError && cards.length === 0 ? (
          <p className="muted">No campaigns yet. Run the seed for the labeled example, or create one.</p>
        ) : null}
        <div className="card-grid">
          {cards.map((campaign) => {
            const funded = campaign.progress.fundedSpots === campaign.progress.totalSpots && campaign.progress.totalSpots > 0;
            return (
              <a key={campaign.id} href={`/c/${campaign.slug}`} className="card listing">
                <div className="pills">
                  {campaign.isExample ? <span className="pill example">Example · testnet</span> : null}
                  {funded ? <span className="badge">Funded</span> : null}
                </div>
                <h3>{campaign.eventName}</h3>
                <p className="muted">{campaign.builderName}</p>
                <p className="muted">{campaign.location}</p>
                <p className="amount">{campaign.progress.raised} of {campaign.progress.total} USDC</p>
                <p>{campaign.progress.available}/{campaign.progress.totalSpots} spots left</p>
                <div className="progress" aria-hidden="true">
                  <span style={{ width: `${Math.min(campaign.progress.percent, 100)}%` }} />
                </div>
              </a>
            );
          })}
        </div>
      </section>

      {justFunded.length > 0 ? (
        <section className="section">
          <h2>Just funded</h2>
          <ul className="activity">
            {justFunded.map((item) => (
              <li key={item.hash}>
                <a href={`/c/${item.campaignSlug}`}>{item.eventName}</a>
                {" · "}
                {item.spotName}
                {item.amountUsdc ? <span className="amount"> · {item.amountUsdc} USDC</span> : null}
                {" · "}
                <a className="hash" href={item.explorerUrl}>{item.hash.slice(0, 10)}…</a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="section">
        <h2>How it works</h2>
        <ol className="how">
          <li>
            <span>1</span>
            <div>
              <h3>Publish a campaign</h3>
              <p>Name the event and the spots you still need: flight, lodging, ticket. Share the page.</p>
            </div>
          </li>
          <li>
            <span>2</span>
            <div>
              <h3>A sponsor funds one spot</h3>
              <p>They pay that USDC into a Trustless Work escrow on Stellar. Waytern never holds the money.</p>
            </div>
          </li>
          <li>
            <span>3</span>
            <div>
              <h3>Release when the trip is real</h3>
              <p>You share a public acceptance link. The sponsor approves it and releases the USDC before the trip.</p>
            </div>
          </li>
        </ol>
      </section>

      <section className="section">
        <h2>Questions</h2>
        <details>
          <summary>Where does the USDC sit?</summary>
          <p>In a Trustless Work single-release escrow on Stellar. The server builds unsigned transactions. Your wallet signs them. Waytern does not custody the funds.</p>
        </details>
        <details>
          <summary>Is this mainnet?</summary>
          <p>This preview is Stellar testnet and test USDC. It is not money. Mainnet is a config switch and is not enabled here.</p>
        </details>
        <details>
          <summary>Has the code been audited?</summary>
          <p>No. Treat it as hackathon software. Read the transaction in your wallet before you sign.</p>
        </details>
        <details>
          <summary>Why does funding say the escrow is not configured?</summary>
          <p>The Trustless Work API key is not set on this preview. You can read campaigns and open a spot. Funding stops with “Escrow not configured yet.”</p>
        </details>
      </section>
    </main>
  );
}
