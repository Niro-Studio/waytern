import { CampaignBoard } from "@/components/CampaignBoard";
import { CheckIcon } from "@/components/icons";
import { getNetwork } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { listCampaignCards, listHomeActivity } from "@/lib/domain/queries";
import { isAppError } from "@/lib/errors";
import { initials, relativeTime } from "@/lib/present";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const network = getNetwork();
  let cards: Awaited<ReturnType<typeof listCampaignCards>> = [];
  let activity: Awaited<ReturnType<typeof listHomeActivity>> = [];
  let databaseError: string | null = null;
  try {
    const db = getDb();
    [cards, activity] = await Promise.all([listCampaignCards(db), listHomeActivity(db)]);
  } catch (error) {
    databaseError = isAppError(error) ? error.message : "The database is not available. Set DATABASE_URL, migrate, and seed.";
  }

  const models = cards.map((campaign) => ({
    id: campaign.id,
    slug: campaign.slug,
    eventName: campaign.eventName,
    builderName: campaign.builderName,
    location: campaign.location,
    isExample: campaign.isExample,
    deadline: campaign.deadline.toISOString(),
    progress: campaign.progress,
    spots: campaign.spots,
  }));

  return (
    <main>
      <div className="hero">
        {network.name === "testnet" ? (
          <span className="chip testnet"><span className="dot" />Live on Stellar testnet</span>
        ) : (
          <span className="chip funded">Stellar mainnet</span>
        )}
        <h1 className="display">Help builders get there.</h1>
        <p className="lead">
          Sponsor a builder&apos;s flight, lodging or ticket to a hackathon or conference. Your USDC waits in escrow and is released when the builder shows proof of the trip: a booking, ticket or event acceptance.
        </p>
        <div className="ctas">
          <a className="btn primary lg" href="/campaigns/new">Start a campaign</a>
          <a className="btn secondary lg" href="#campaigns">Sponsor a builder</a>
        </div>
        <p className="note">Free for builders · Funds never touch Waytern&apos;s wallet</p>
        <img
          className="hero-art"
          src="/hero-tag.svg"
          alt="Waytern luggage tag with sponsor spots (example data)"
          width={1200}
          height={900}
        />
        <div className="ticker">
          {activity.length > 0 ? (
            activity.slice(0, 3).map((item) => (
              <a className="tick" href={`/c/${item.campaignSlug}`} key={item.hash}>
                <span className="avatar">{initials(item.spotName)}</span>
                <span>
                  {item.spotName} {item.operation}
                  {item.isExample ? " · example data" : ""}
                </span>
                <span className="mono">
                  {item.amountUsdc ? `$${item.amountUsdc}` : item.status} · {relativeTime(item.createdAt)}
                </span>
              </a>
            ))
          ) : (
            <>
              <span className="eyebrow">Latest activity · example data</span>
              <span className="tick"><span className="avatar">EB</span>Flight spot funded <span className="mono">$100 · 2h</span></span>
              <span className="tick"><span className="avatar">EX</span>Ticket spot reserved <span className="mono">$150 · 5h</span></span>
              <span className="tick"><span className="avatar">EG</span>Campaign published <span className="mono">3 spots · 1d</span></span>
            </>
          )}
        </div>
      </div>

      <section className="band" id="campaigns">
        <div className="panel">
          {databaseError ? <p className="form-error">{databaseError}</p> : null}
          {!databaseError && cards.length === 0 ? (
            <p className="muted">No campaigns yet. Run the seed for the labeled example, or create one.</p>
          ) : null}
          <CampaignBoard cards={models} />
        </div>
      </section>

      <section className="band" id="how">
        <div className="sec-head">
          <div>
            <div className="eyebrow">How it works</div>
            <h2 className="sec" style={{ marginTop: 10 }}>Three steps, one escrow</h2>
          </div>
          <p>Every spot is a separate milestone. Sponsors pick the one they want to cover. USDC is released when the builder shows proof of the trip: a booking, ticket or event acceptance.</p>
        </div>
        <div className="steps">
          <article className="step">
            <span className="n">01</span>
            <h3>Builder posts the trip</h3>
            <p>Event, dates and the spots still missing: flight, lodging, ticket. Each spot has a fixed USDC amount.</p>
            <div className="ex mono">SPOT 01 · FLIGHT · $100</div>
          </article>
          <article className="step">
            <span className="n">02</span>
            <h3>Sponsor funds a spot</h3>
            <p>Connect a Stellar wallet and send USDC to the escrow contract for that spot. You can see the transaction on Stellar Expert.</p>
            <div className="ex mono">HELD IN ESCROW</div>
          </article>
          <article className="step">
            <span className="n">03</span>
            <h3>Released on proof</h3>
            <p>The builder shares proof of the trip: a booking, ticket or event acceptance. The sponsor approves it and releases the USDC before the trip.</p>
            <div className="ex mono">RELEASED · PROOF APPROVED</div>
          </article>
        </div>
      </section>

      <section className="band" id="trust">
        <div className="sec-head">
          <div>
            <div className="eyebrow">Trust</div>
            <h2 className="sec" style={{ marginTop: 10 }}>Rules you can check yourself</h2>
          </div>
        </div>
        <div className="bento">
          <article className="tile big">
            <span className="ic"><CheckIcon /></span>
            <h3>Waytern never holds the money</h3>
            <p>Each spot is a milestone in a Trustless Work escrow on Stellar. The contract holds the USDC, not us.</p>
            <div className="flow">
              <div>Sponsor wallet<span className="mono">SENDS</span></div>
              <div>Escrow contract<span className="mono">HOLDS</span></div>
              <div>Builder wallet<span className="mono">ON PROOF</span></div>
            </div>
          </article>
          <article className="tile">
            <span className="ic"><CheckIcon /></span>
            <h3>{network.name === "testnet" ? "Testnet, said plainly" : "Mainnet, said plainly"}</h3>
            <p>
              {network.name === "testnet"
                ? "Today everything runs on Stellar testnet with test USDC. No real money moves."
                : "This deployment is configured for Stellar mainnet and real USDC. The code is not audited."}
            </p>
          </article>
          <article className="tile">
            <span className="ic"><CheckIcon /></span>
            <h3>Proof before release</h3>
            <p>USDC is released when the builder shows proof of the trip — a booking, ticket or event acceptance — and the sponsor signs the release.</p>
          </article>
          <article className="tile">
            <span className="ic"><CheckIcon /></span>
            <h3>Every transaction is public</h3>
            <p>Each funding links to its hash on Stellar Expert.</p>
          </article>
          <article className="tile">
            <span className="ic"><CheckIcon /></span>
            <h3>Pay for one spot</h3>
            <p>Cover just the ticket or just the flight. No bundles.</p>
          </article>
        </div>
      </section>

      <section className="band dual" id="sponsors">
        <div className="panel">
          <div className="eyebrow">For builders</div>
          <h3>Going somewhere that matters?</h3>
          <p className="muted">Post your trip and share the link. Sponsors fund a spot into escrow. Waytern never holds the USDC.</p>
          <ul>
            <li><CheckIcon />Spots for flight, lodging and a ticket</li>
            <li><CheckIcon />Freighter wallet, no bank needed</li>
            <li><CheckIcon />Your story, your link</li>
          </ul>
          <a className="btn primary" href="/campaigns/new">Start a campaign</a>
        </div>
        <div className="panel dark">
          <div className="eyebrow">For sponsors</div>
          <h3>Back a builder, not a promise.</h3>
          <p>Choose the exact spot you cover and follow it on-chain until it&apos;s released.</p>
          <ul>
            <li><CheckIcon />See the trip, the event and the amount</li>
            <li><CheckIcon />USDC held in escrow until proof</li>
            <li><CheckIcon />Public transaction hash</li>
          </ul>
          <a className="btn primary" href="#campaigns">Browse campaigns</a>
        </div>
      </section>

      <section className="band" id="faq">
        <div className="sec-head" style={{ justifyContent: "center", textAlign: "center" }}>
          <div>
            <div className="eyebrow">FAQ</div>
            <h2 className="sec" style={{ marginTop: 10 }}>Questions</h2>
          </div>
        </div>
        <div className="faq">
          <details className="q" open>
            <summary>Is this real money? <span>+</span></summary>
            <p>Not on this preview. Waytern runs on Stellar testnet with test USDC while the flow is validated. Test USDC has no value.</p>
          </details>
          <details className="q">
            <summary>What happens if the builder doesn&apos;t go? <span>+</span></summary>
            <p>This MVP does not refund automatically. USDC stays in the escrow contract until the sponsor signs a release. Waytern cannot move it.</p>
          </details>
          <details className="q">
            <summary>What counts as proof? <span>+</span></summary>
            <p>Proof of the trip is a booking, ticket or event acceptance: a public link the sponsor is allowed to see. Do not upload a passport or a private document.</p>
          </details>
          <details className="q">
            <summary>Do sponsors get anything in return? <span>+</span></summary>
            <p>Each spot says what it covers and what the sponsor gets, such as a logo on the campaign page. The escrow releases on proof of the trip (booking, ticket or event acceptance); the recognition is delivered by the builder. Presence, not performance: no impressions or clicks are promised.</p>
          </details>
          <details className="q">
            <summary>Why does funding say the escrow is not configured? <span>+</span></summary>
            <p>The Trustless Work API key is not set on this preview. You can read campaigns and open a spot. Funding stops with “Escrow not configured yet.”</p>
          </details>
        </div>
      </section>
    </main>
  );
}
