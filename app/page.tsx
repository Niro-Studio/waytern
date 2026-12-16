import { getDb } from "@/lib/db/client";
import { listCampaignCards } from "@/lib/domain/queries";
import { formatUtc } from "@/lib/format";
import { isAppError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let cards: Awaited<ReturnType<typeof listCampaignCards>> = [];
  let databaseError: string | null = null;
  try {
    cards = await listCampaignCards(getDb());
  } catch (error) {
    databaseError = isAppError(error) ? error.message : "The database is not available. Set DATABASE_URL, migrate, and seed.";
  }

  return (
    <main>
      <section className="hero">
        <div className="crossroads" aria-hidden="true" />
      <section className="card stack">
        <h2>A spot for the flight, the room, or the ticket.</h2>
        <p>
          A builder publishes one campaign. A sponsor picks a spot and pays USDC into a Trustless Work
          single-release escrow. After the builder shares proof they were accepted, the sponsor approves
          and releases the funds before the trip.
        </p>
        <ol className="steps">
          <li>The builder creates the campaign and shares the link.</li>
          <li>The sponsor connects Freighter, reviews the amount, network, condition, and destination, and signs.</li>
          <li>One escrow is funded per spot. The spot shows Funded.</li>
          <li>The builder submits the acceptance link. The sponsor approves, then releases.</li>
          <li>The spot shows Disbursed, with hashes linked to stellar.expert.</li>
        </ol>
        <div className="row">
          <a className="button" href="/campaigns/new">Create a campaign</a>
          <a className="button secondary" href="/c/example-cartago-hackathon">Open the example campaign</a>
        </div>
      </section>
      </section>

      <section>
        <h2>Campaigns</h2>
        {databaseError ? <p className="error">{databaseError}</p> : null}
        {!databaseError && cards.length === 0 ? (
          <p className="muted">No campaigns yet. Run the seed for the labeled example, or create one.</p>
        ) : null}
        {cards.map((campaign) => (
          <a key={campaign.id} href={`/c/${campaign.slug}`} className="card" style={{ display: "block", textDecoration: "none" }}>
            <div className="pills">
              {campaign.isExample ? <span className="pill example">Example data</span> : null}
              <span className="pill">{campaign.network}</span>
            </div>
            <h3>{campaign.eventName}</h3>
            <p className="muted">{campaign.builderName} · {campaign.location} · deadline {formatUtc(campaign.deadline)}</p>
            <p className="amount">
              {campaign.progress.raised} of {campaign.progress.total} USDC · {campaign.progress.available}/{campaign.progress.totalSpots} left
            </p>
            <div className="progress" aria-hidden="true">
              <span style={{ width: `${Math.min(campaign.progress.percent, 100)}%` }} />
            </div>
          </a>
        ))}
      </section>
    </main>
  );
}
