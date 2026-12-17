import { DICT, LOCALE, type Lang } from "@/lib/i18n";

export type CampaignKind = "individual" | "community";

export type LandingCampaign = {
  id: string;
  kind: CampaignKind;
  title: string;
  owner: string;
  place: string;
  isExample: boolean;
  href: string | null;
  raised: number;
  total: number;
  milestones: { name: string; priceUsdc: number }[];
  closes: string;
};

/**
 * Illustrative cards for the landing. They are not stored, not clickable and
 * always labeled "Example". Real campaigns come from the database.
 */
export const LANDING_EXAMPLES: LandingCampaign[] = [
  {
    id: "example-individual-hackathon",
    kind: "individual",
    title: "Travel to a hackathon in Lisbon",
    owner: "Example builder",
    place: "Lisbon, Portugal",
    isExample: true,
    href: null,
    raised: 100,
    total: 450,
    milestones: [
      { name: "Flight", priceUsdc: 250 },
      { name: "Lodging", priceUsdc: 120 },
      { name: "Ticket", priceUsdc: 80 },
    ],
    closes: "Feb 28",
  },
  {
    id: "example-individual-course",
    kind: "individual",
    title: "Finish a smart contract security course",
    owner: "Example learner",
    place: "Online",
    isExample: true,
    href: null,
    raised: 0,
    total: 300,
    milestones: [
      { name: "Enrollment", priceUsdc: 180 },
      { name: "Exam fee", priceUsdc: 120 },
    ],
    closes: "Mar 15",
  },
  {
    id: "example-community-lab",
    kind: "community",
    title: "Open hardware lab for a youth coding club",
    owner: "Example community group",
    place: "Nairobi, Kenya",
    isExample: true,
    href: null,
    raised: 600,
    total: 1500,
    milestones: [
      { name: "Equipment purchased", priceUsdc: 900 },
      { name: "First workshop held", priceUsdc: 400 },
      { name: "Public report", priceUsdc: 200 },
    ],
    closes: "Apr 10",
  },
  {
    id: "example-community-garden",
    kind: "community",
    title: "Rainwater tanks for a school garden",
    owner: "Example neighborhood association",
    place: "Medellin, Colombia",
    isExample: true,
    href: null,
    raised: 0,
    total: 1200,
    milestones: [
      { name: "Tanks installed", priceUsdc: 700 },
      { name: "Garden planted", priceUsdc: 300 },
      { name: "Photo report", priceUsdc: 200 },
    ],
    closes: "May 02",
  },
];

export type RealCardInput = {
  id: string;
  slug: string;
  eventName: string;
  builderName: string;
  location: string;
  isExample: boolean;
  deadline: string;
  progress: { raised: string; total: string };
  spots: { name: string }[];
};

/** Real, non-example campaigns are individual trips today; examples fill the rest. */
export function buildLandingCampaigns(real: RealCardInput[], lang: Lang = "en"): LandingCampaign[] {
  const mapped: LandingCampaign[] = real
    .filter((card) => !card.isExample)
    .map((card) => ({
      id: card.id,
      kind: "individual" as const,
      title: card.eventName,
      owner: card.builderName,
      place: card.location,
      isExample: false,
      href: `/c/${card.slug}`,
      raised: Number(card.progress.raised),
      total: Number(card.progress.total),
      milestones: card.spots.map((spot) => ({ name: spot.name, priceUsdc: 0 })),
      closes: new Intl.DateTimeFormat(LOCALE[lang], { month: "short", day: "2-digit", timeZone: "UTC" }).format(new Date(card.deadline)),
    }));
  return [...mapped, ...LANDING_EXAMPLES.map((example) => localizeExample(example, lang))];
}

function localizeExample(example: LandingCampaign, lang: Lang): LandingCampaign {
  const text = DICT[lang].examples[example.id];
  if (!text) return example;
  return {
    ...example,
    title: text.title,
    owner: text.owner,
    place: text.place,
    closes: text.closes,
    milestones: example.milestones.map((milestone, index) => ({ ...milestone, name: text.milestones[index] ?? milestone.name })),
  };
}

export function filterLanding(cards: LandingCampaign[], filter: "all" | CampaignKind): LandingCampaign[] {
  return filter === "all" ? cards : cards.filter((card) => card.kind === filter);
}
