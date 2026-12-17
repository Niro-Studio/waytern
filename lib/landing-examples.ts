import { DICT, LOCALE, type Lang } from "@/lib/i18n";
import { normalizeKind, type Category } from "@/lib/categories";

export type CampaignKind = "individual" | "community";

export type LandingCampaign = {
  id: string;
  kind: CampaignKind;
  category: Category;
  title: string;
  owner: string;
  place: string | null;
  coverUrl: string | null;
  deadline: string | null;
  createdAt: string;
  isExample: boolean;
  href: string | null;
  raised: number;
  total: number;
  milestones: { name: string; priceUsdc: number }[];
  closes: string | null;
};

/**
 * Illustrative cards for the landing. They are not stored, not clickable and
 * always labeled "Example". Real campaigns come from the database.
 */
export const LANDING_EXAMPLES: LandingCampaign[] = [
  {
    id: "example-individual-hackathon",
    kind: "individual",
    category: "travel_to_event",
    title: "Travel to a hackathon in Lisbon",
    owner: "Example builder",
    place: "Lisbon, Portugal",
    coverUrl: null,
    deadline: null,
    createdAt: "2026-01-01T00:00:00.000Z",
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
    category: "education",
    title: "Finish a smart contract security course",
    owner: "Example learner",
    place: "Online",
    coverUrl: null,
    deadline: null,
    createdAt: "2026-01-01T00:00:00.000Z",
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
    category: "impact_project",
    title: "Open hardware lab for a youth coding club",
    owner: "Example community group",
    place: "Nairobi, Kenya",
    coverUrl: null,
    deadline: null,
    createdAt: "2026-01-01T00:00:00.000Z",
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
    category: "environment",
    title: "Rainwater tanks for a school garden",
    owner: "Example neighborhood association",
    place: "Medellin, Colombia",
    coverUrl: null,
    deadline: null,
    createdAt: "2026-01-01T00:00:00.000Z",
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
  eventName: string | null;
  title?: string;
  campaignType?: string;
  category?: string;
  coverUrl?: string | null;
  createdAt?: Date | string;
  builderName: string;
  location: string | null;
  isExample: boolean;
  deadline: string | null;
  progress: { raised: string; total: string };
  spots: { name: string }[];
};

/** Real, non-example campaigns, mapped to the card model. */
export function mapRealCampaigns(real: RealCardInput[], lang: Lang = "en"): LandingCampaign[] {
  return real
    .filter((card) => !card.isExample)
    .map((card) => {
      const kind = normalizeKind(card.campaignType ?? "individual", card.category ?? "travel_to_event");
      return {
        id: card.id,
        kind: kind.type,
        category: kind.category,
        title: card.title ?? card.eventName ?? "",
        owner: card.builderName,
        place: card.location,
        coverUrl: card.coverUrl ?? null,
        deadline: card.deadline,
        createdAt: card.createdAt ? new Date(card.createdAt).toISOString() : "1970-01-01T00:00:00.000Z",
        isExample: false,
        href: `/c/${card.slug}`,
        raised: Number(card.progress.raised),
        total: Number(card.progress.total),
        milestones: card.spots.map((spot) => ({ name: spot.name, priceUsdc: 0 })),
        closes: card.deadline
          ? new Intl.DateTimeFormat(LOCALE[lang], { month: "short", day: "2-digit", timeZone: "UTC" }).format(new Date(card.deadline))
          : null,
      };
    });
}

/** Real campaigns first; the illustrated examples fill the rest. */
export function buildLandingCampaigns(real: RealCardInput[], lang: Lang = "en"): LandingCampaign[] {
  return [...mapRealCampaigns(real, lang), ...LANDING_EXAMPLES.map((example) => localizeExample(example, lang))];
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
