import "./landing.css";
import { FeaturedCampaigns } from "@/components/FeaturedCampaigns";
import { HowItWorks } from "@/components/HowItWorks";
import { PageFX } from "@/components/PageFX";
import { Reveal } from "@/components/Reveal";
import { getNetwork } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { listCampaignCards } from "@/lib/domain/queries";
import { isAppError } from "@/lib/errors";
import { buildLandingCampaigns } from "@/lib/landing-examples";
import { SPONSORING_PREVIEW_NOTE } from "@/lib/present";

export const dynamic = "force-dynamic";

const STEPS = [
  { n: "01", title: "Create campaign", body: "Name the goal and split it into milestones, each with a fixed USDC amount and a condition to meet." },
  { n: "02", title: "Sponsor a milestone", body: "A sponsor picks the milestone they want to cover and signs the funding in their own Stellar wallet." },
  { n: "03", title: "Funds held in escrow", body: "The USDC sits in a Trustless Work escrow contract on Stellar. Waytern never holds it." },
  { n: "04", title: "Released on proof", body: "When the milestone condition is met and the sponsor approves the proof, the escrow releases the USDC." },
];

const FAQ = [
  { q: "Is this real money?", a: "Not on this preview. Waytern runs on Stellar testnet with test USDC while the flow is validated. Test USDC has no value." },
  { q: "Who holds the funds?", a: "A single-release escrow contract on Stellar holds the USDC for each milestone. Waytern cannot move it." },
  { q: "What counts as proof?", a: "Each milestone states its own condition, for example a booking, a ticket, an event acceptance or a public report. Share a public link and never a private document." },
  { q: "What if a milestone is never met?", a: "This MVP does not refund automatically. The USDC stays in escrow until the sponsor signs a release." },
  { q: "Can I fund a whole campaign at once?", a: "Not yet. Today a sponsor funds one milestone at a time. Funding an entire campaign is coming soon." },
  { q: "Why can't I sponsor on this preview?", a: SPONSORING_PREVIEW_NOTE },
];

export default async function HomePage() {
  const network = getNetwork();
  let cards: Awaited<ReturnType<typeof listCampaignCards>> = [];
  let databaseError: string | null = null;
  try {
    cards = await listCampaignCards(getDb());
  } catch (error) {
    databaseError = isAppError(error) ? error.message : "Live campaigns are not available right now.";
  }

  const featured = buildLandingCampaigns(
    cards.map((card) => ({
      id: card.id,
      slug: card.slug,
      eventName: card.eventName,
      builderName: card.builderName,
      location: card.location,
      isExample: card.isExample,
      deadline: card.deadline.toISOString(),
      progress: card.progress,
      spots: card.spots,
    })),
  );

  return (
    <main className="lp">
      <PageFX />
      <section className="lp-hero">
        <div className="lp-stripes hero" aria-hidden="true" />
        <div className="lp-glow" aria-hidden="true" />
        <div className="lp-hero-in">
          <span className="lp-pill">Escrow on Stellar · {network.name === "testnet" ? "testnet" : "mainnet"}</span>
          <h1 className="lp-display">
            Back the people and projects <em>moving forward.</em>
          </h1>
          <p className="lp-lead">
            Waytern is a marketplace of campaigns with milestones funded in escrow. Your USDC is held on Stellar and released when a milestone is met.
          </p>
          <div className="lp-ctas">
            <a className="lp-btn primary" href="/campaigns/new">Start a campaign</a>
            <a className="lp-btn ghost" href="#campaigns">Explore campaigns</a>
          </div>
        </div>
      </section>

      <section className="lp-section" id="cases">
        <Reveal className="lp-head">
          <p className="lp-eyebrow">Two ways to use it</p>
          <h2 className="lp-h2">One escrow, <em>two</em> kinds of campaign.</h2>
          <p className="lp-sub">Fund a person with a concrete goal or a community with a plan. Every milestone is paid only when it is met.</p>
        </Reveal>
        <div className="lp-grid lp-two">
          <Reveal className="lp-card lp-case">
            <p className="lp-eyebrow">Individual campaigns</p>
            <h3>A person funds a concrete goal.</h3>
            <p>Travel to a hackathon, get the equipment you need or pay for a course. Each cost is its own milestone with a fixed amount.</p>
            <p className="lp-ex"><b>Example:</b> a builder accepted to a hackathon posts the flight, the lodging and the ticket as three milestones.</p>
            <p className="lp-funds"><b>Each milestone funds:</b> one cost, released when its proof is approved.</p>
          </Reveal>
          <Reveal className="lp-card lp-case feature" delay={80}>
            <p className="lp-eyebrow">Community impact projects</p>
            <h3>A group funds a project with checkpoints.</h3>
            <p>An organization or community sets verifiable milestones, so sponsors can see what each contribution unlocks.</p>
            <p className="lp-ex"><b>Example:</b> a youth club raises money for a lab, with equipment bought, first workshop held and a public report.</p>
            <p className="lp-funds"><b>Each milestone funds:</b> one verifiable step of the project.</p>
          </Reveal>
        </div>
        <Reveal className="lp-sponsor">
          <p>
            <b>Sponsors</b> can fund a single milestone today.
          </p>
          <button type="button" className="lp-btn ghost" disabled aria-disabled="true">
            Fund entire campaign <span className="lp-soon">Coming soon</span>
          </button>
        </Reveal>
      </section>

      <section className="lp-section" id="how">
        <Reveal className="lp-head">
          <p className="lp-eyebrow">How it works</p>
          <h2 className="lp-h2">Four steps from goal to <em>proof.</em></h2>
          <p className="lp-sub">No middleman holds the money. The contract does, and it follows the rules set up front.</p>
        </Reveal>
        <HowItWorks steps={STEPS} />
      </section>

      <section className="lp-section" id="campaigns">
        <Reveal className="lp-head">
          <p className="lp-eyebrow">Featured campaigns</p>
          <h2 className="lp-h2">Find something worth <em>backing.</em></h2>
          <p className="lp-sub">Filter by type and fund the milestone you care about.</p>
        </Reveal>
        {databaseError ? <p className="lp-fine" role="status">Live campaigns are not available right now. Examples are shown below.</p> : null}
        <FeaturedCampaigns cards={featured} />
      </section>

      <section className="lp-dark" id="escrow">
        <div className="lp-stripes" aria-hidden="true" />
        <div className="lp-dark-in">
          <Reveal className="lp-head">
            <p className="lp-eyebrow on-dark">Why escrow</p>
            <h2 className="lp-h2">Rules you can <em>check yourself.</em></h2>
          </Reveal>
          <div className="lp-grid lp-three">
            <Reveal className="lp-dcard">
              <h3>On-chain transparency</h3>
              <p>Every funding and release is a Stellar transaction. Each one links to its hash on Stellar Expert.</p>
              <a href={network.explorerUrl}>Open Stellar Expert</a>
            </Reveal>
            <Reveal className="lp-dcard" delay={70}>
              <h3>Release by milestone</h3>
              <p>USDC for a milestone moves only when its condition is met and the sponsor approves the proof.</p>
            </Reveal>
            <Reveal className="lp-dcard" delay={140}>
              <h3>Not held by Waytern</h3>
              <p>The contract holds the funds, not us. Sponsors and builders sign in their own wallets.</p>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="lp-section" id="faq">
        <Reveal className="lp-head center">
          <p className="lp-eyebrow">FAQ</p>
          <h2 className="lp-h2">Straight <em>answers.</em></h2>
        </Reveal>
        <div className="lp-faq">
          {FAQ.map((item, index) => (
            <details key={item.q} open={index === 0}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
