import "./landing.css";
import { CardGroup, type CardItem } from "@/components/landing/CardGroup";
import { Featured } from "@/components/landing/Featured";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks, type Step } from "@/components/landing/HowItWorks";
import { LandingNav } from "@/components/landing/LandingNav";
import { Marquee } from "@/components/landing/Marquee";
import { Reveal } from "@/components/landing/motion";
import { WhyEscrow } from "@/components/landing/WhyEscrow";
import { getNetwork } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { listCampaignCards } from "@/lib/domain/queries";
import { isAppError } from "@/lib/errors";
import { buildLandingCampaigns } from "@/lib/landing-examples";
import { SPONSORING_PREVIEW_NOTE } from "@/lib/present";

export const dynamic = "force-dynamic";

const CASES: CardItem[] = [
  {
    id: "individual",
    label: "01 · Individual campaigns",
    title: "A person funds a concrete goal.",
    body: "Travel to a hackathon, get the equipment you need or pay for a course. Each cost is its own milestone with a fixed amount.",
    lines: [
      { k: "Example:", v: "a builder accepted to a hackathon posts the flight, the lodging and the ticket as three milestones." },
      { k: "Each milestone funds:", v: "one cost, released when its proof is approved." },
    ],
  },
  {
    id: "community",
    label: "02 · Community impact projects",
    title: "A group funds a project with checkpoints.",
    body: "An organization or community sets verifiable milestones, so sponsors can see what each contribution unlocks.",
    lines: [
      { k: "Example:", v: "a youth club raises money for a lab, with equipment bought, first workshop held and a public report." },
      { k: "Each milestone funds:", v: "one verifiable step of the project." },
    ],
  },
];

const STEPS: Step[] = [
  { id: "s1", label: "01", title: "Create campaign", body: "Name the goal and split it into milestones, each with a fixed USDC amount and a condition to meet." },
  { id: "s2", label: "02", title: "Sponsor a milestone", body: "A sponsor picks the milestone they want to cover and signs the funding in their own Stellar wallet." },
  { id: "s3", label: "03", title: "Funds held in escrow", body: "The USDC sits in a Trustless Work escrow contract on Stellar. Waytern never holds it." },
  { id: "s4", label: "04", title: "Released on proof", body: "When the milestone condition is met and the sponsor approves the proof, the escrow releases the USDC." },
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
    <main className="lp2">
      <LandingNav />
      <Hero />
      <Marquee />

      <section className="lp2-section" id="cases">
        <Reveal className="lp2-head">
          <p className="lp2-mono">[ Two ways to use it ]</p>
          <h2 className="lp2-h2">One escrow, <span className="lp2-grad">two kinds</span> of campaign.</h2>
          <p className="lp2-sub">Fund a person with a concrete goal or a community with a plan. Every milestone is paid only when it is met.</p>
        </Reveal>
        <CardGroup items={CASES} className="lp2-grid lp2-two" />
        <Reveal className="lp2-sponsor">
          <p><b>Sponsors</b> can fund a single milestone today.</p>
          <button type="button" className="lp2-btn ghost" disabled aria-disabled="true">
            Fund entire campaign <span className="lp2-soon">Coming soon</span>
          </button>
        </Reveal>
      </section>

      <section className="lp2-section" id="how">
        <Reveal className="lp2-head">
          <p className="lp2-mono">[ How it works ]</p>
          <h2 className="lp2-h2">Four steps from goal to <span className="lp2-grad">proof.</span></h2>
          <p className="lp2-sub">No middleman holds the money. The contract does, and it follows the rules set up front.</p>
        </Reveal>
        <HowItWorks steps={STEPS} />
      </section>

      <section className="lp2-section" id="campaigns">
        <Reveal className="lp2-head">
          <p className="lp2-mono">[ Featured campaigns ]</p>
          <h2 className="lp2-h2">Find something worth <span className="lp2-grad">backing.</span></h2>
          <p className="lp2-sub">Filter by type and fund the milestone you care about.</p>
        </Reveal>
        {databaseError ? <p className="lp2-fine" role="status">Live campaigns are not available right now. Examples are shown below.</p> : null}
        <Featured cards={featured} />
      </section>

      <WhyEscrow explorerUrl={network.explorerUrl} />

      <section className="lp2-section" id="faq">
        <Reveal className="lp2-head center">
          <p className="lp2-mono">[ FAQ ]</p>
          <h2 className="lp2-h2">Straight <span className="lp2-grad">answers.</span></h2>
        </Reveal>
        <Reveal className="lp2-faq">
          {FAQ.map((item, index) => (
            <details key={item.q} open={index === 0}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </Reveal>
      </section>
    </main>
  );
}
