import { campaignUsdcIssue, toCents } from "@/lib/money";
import { isDataUrl, isSafeDataImage } from "@/lib/image-url";
import type { ProofType } from "@/lib/categories";

export type SpotDraft = {
  name: string;
  priceUsdc: string;
  covers: string;
  sponsorGets: string;
};

export type CampaignDraft = {
  builderName: string;
  eventName: string;
  eventUrl: string;
  location: string;
  purpose: string;
  deadline: string;
  spots: SpotDraft[];
  budgetUsdc: string;
  evidenceUrl: string;
  releaseCondition: string;
};

export type FieldIssue = {
  step: 1 | 2 | 3;
  field: string;
  message: string;
};

export function deadlineIssue(value: string, now = Date.now()): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "Enter a deadline.";
  const deadline = new Date(trimmed);
  if (Number.isNaN(deadline.getTime())) return "The deadline is not a valid date.";
  if (deadline.getTime() <= now) return "The deadline must be in the future.";
  const limit = new Date(now);
  limit.setUTCFullYear(limit.getUTCFullYear() + 1);
  if (deadline.getTime() > limit.getTime()) return "The deadline must be within 1 year.";
  return null;
}

const COVER_IMAGE_MESSAGE = "The cover image must be an https link or a PNG, JPEG, WebP or GIF image under 500 KB.";

function httpUrlMessage(value: string, emptyMessage: string, label: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 8) return emptyMessage;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return `${label} must start with http:// or https://.`;
  } catch {
    return `${label} must be an http(s) URL.`;
  }
  return null;
}

export function firstIssue(draft: CampaignDraft, through: 1 | 2 | 3 = 3, now = Date.now()): FieldIssue | null {
  if (through >= 1) {
    if (draft.builderName.trim().length < 2) return { step: 1, field: "builderName", message: "Enter your name." };
    if (draft.builderName.trim().length > 80) return { step: 1, field: "builderName", message: "Name must be 80 characters or fewer." };
    if (draft.eventName.trim().length < 2) return { step: 1, field: "eventName", message: "Enter the event name." };
    if (draft.eventName.trim().length > 80) return { step: 1, field: "eventName", message: "Event name must be 80 characters or fewer." };
    const eventUrl = httpUrlMessage(draft.eventUrl, "Enter the event URL.", "Event URL");
    if (eventUrl) return { step: 1, field: "eventUrl", message: eventUrl };
    if (draft.location.trim().length < 2) return { step: 1, field: "location", message: "Enter the location." };
    if (draft.location.trim().length > 80) return { step: 1, field: "location", message: "Location must be 80 characters or fewer." };
    if (draft.purpose.trim().length < 10) return { step: 1, field: "purpose", message: "Describe the trip in a sentence or two." };
    const deadline = deadlineIssue(draft.deadline, now);
    if (deadline) return { step: 1, field: "deadline", message: deadline };
  }

  if (through >= 2) {
    if (draft.spots.length < 1) return { step: 2, field: "spots", message: "Add at least one spot." };
    if (draft.spots.length > 12) return { step: 2, field: "spots", message: "A campaign can have at most 12 spots." };
    for (const [index, spot] of draft.spots.entries()) {
      if (spot.name.trim().length < 2) return { step: 2, field: `spot-${index}-name`, message: "Enter a spot name." };
      if (spot.name.trim().length > 80) return { step: 2, field: `spot-${index}-name`, message: "Spot names must be 80 characters or fewer." };
      const priceIssue = campaignUsdcIssue(spot.priceUsdc, "price");
      if (priceIssue) return { step: 2, field: `spot-${index}-price`, message: priceIssue };
      if (spot.covers.trim().length < 2) return { step: 2, field: `spot-${index}-covers`, message: "Describe what this spot covers." };
      if (spot.covers.trim().length > 280) return { step: 2, field: `spot-${index}-covers`, message: "What the spot covers must be 280 characters or fewer." };
      if (spot.sponsorGets.trim().length < 2) return { step: 2, field: `spot-${index}-sponsor`, message: "Describe what the sponsor gets." };
      if (spot.sponsorGets.trim().length > 280) {
        return { step: 2, field: `spot-${index}-sponsor`, message: "What the sponsor gets must be 280 characters or fewer." };
      }
    }
    const budgetIssue = campaignUsdcIssue(draft.budgetUsdc, "budget");
    if (budgetIssue) return { step: 2, field: "budgetUsdc", message: budgetIssue };
    const missing = draft.spots.reduce((sum, spot) => sum + toCents(spot.priceUsdc.trim()), 0n);
    if (toCents(draft.budgetUsdc.trim()) < missing) {
      return {
        step: 2,
        field: "budgetUsdc",
        message: "The trip budget must be at least the sum of the spot prices. The budget is the whole trip; the spots are the amount still missing.",
      };
    }
  }

  if (through >= 3) {
    const evidence = httpUrlMessage(draft.evidenceUrl, "Enter a public eligibility link.", "Eligibility evidence URL");
    if (evidence) return { step: 3, field: "evidenceUrl", message: evidence };
    if (draft.releaseCondition.trim().length < 10) {
      return { step: 3, field: "releaseCondition", message: "Describe when the sponsor should release the USDC." };
    }
  }

  return null;
}

export function locatePublishError(message: string, field?: string): { step: 1 | 2 | 3; field: string } {
  if (field) {
    if (field === "budgetUsdc" || field === "spots" || field.startsWith("spot-")) return { step: 2, field };
    if (field === "evidenceUrl" || field === "releaseCondition") return { step: 3, field };
    return { step: 1, field };
  }
  const text = message.toLowerCase();
  if (text.includes("event url")) return { step: 1, field: "eventUrl" };
  if (text.includes("event name")) return { step: 1, field: "eventName" };
  if (text.includes("your name") || text.includes("name must be")) return { step: 1, field: "builderName" };
  if (text.includes("location")) return { step: 1, field: "location" };
  if (text.includes("deadline") || text.includes("valid date")) return { step: 1, field: "deadline" };
  if (text.includes("description") || text.includes("sentence")) return { step: 1, field: "purpose" };
  if (text.includes("eligibility") || text.includes("evidence url")) return { step: 3, field: "evidenceUrl" };
  if (text.includes("release")) return { step: 3, field: "releaseCondition" };
  if (text.includes("sum of the spot") || text.includes("trip budget") || text.includes("enter a budget") || text.includes("budget must")) {
    return { step: 2, field: "budgetUsdc" };
  }
  if (text.includes("use at most 2 decimals") || text.includes("spot price") || text.includes("usdc amount such as")) {
    return { step: 2, field: "spot-0-price" };
  }
  if (text.includes("what this spot covers") || text.includes("spot covers")) return { step: 2, field: "spot-0-covers" };
  if (text.includes("sponsor gets")) return { step: 2, field: "spot-0-sponsor" };
  if (text.includes("spot name")) return { step: 2, field: "spot-0-name" };
  return { step: 1, field: "eventUrl" };
}

/* Other categories: same flow, adapted fields. The travel rules above stay as they are. */
export type MilestoneDraft = {
  name: string;
  priceUsdc: string;
  releaseCondition: string;
  /** One or more of link, photo, document. At least one is required. */
  proofTypes: ProofType[];
};

/** Next unused "Name #n" so duplicated spots stay easy to tell apart. */
export function numberedCopyName(name: string, existing: string[]): string {
  const trimmed = name.trim();
  const base = trimmed.replace(/\s+#\d+$/u, "") || trimmed;
  if (!base) return trimmed;
  const taken = new Set(existing.map((item) => item.trim().toLowerCase()));
  let n = 2;
  let candidate = `${base} #${n}`;
  while (taken.has(candidate.toLowerCase())) {
    n += 1;
    candidate = `${base} #${n}`;
  }
  return candidate.slice(0, 80);
}

function cloneDraft<T extends { name: string; proofTypes?: ProofType[] }>(source: T, existingNames: string[]): T {
  const copy = { ...source, name: numberedCopyName(source.name, existingNames) };
  if (source.proofTypes) copy.proofTypes = [...source.proofTypes];
  return copy;
}

/** Appends a copy of the milestone: same amount, release condition and proof types, with a numbered name. */
export function duplicateAt<T extends { name: string; proofTypes: ProofType[] }>(items: T[], index: number, max = 10): T[] {
  const source = items[index];
  if (!source || items.length >= max) return items;
  const copy = cloneDraft(source, items.map((item) => item.name));
  return [...items, copy];
}

/** Appends a copy of a travel spot, keeping price, covers and sponsor perks. */
export function duplicateSpotAt<T extends { name: string }>(items: T[], index: number, max = 12): T[] {
  const source = items[index];
  if (!source || items.length >= max) return items;
  const copy = cloneDraft(source, items.map((item) => item.name));
  return [...items, copy];
}

/** Builds `count` identical spots from a template. The first keeps the original name; the rest are numbered. */
export function identicalFrom<T extends { name: string; proofTypes?: ProofType[] }>(template: T, count: number, max: number): T[] {
  const n = Math.max(1, Math.min(max, Math.floor(count)));
  const first = { ...template };
  if (template.proofTypes) first.proofTypes = [...template.proofTypes];
  const items: T[] = [first];
  for (let i = 1; i < n; i += 1) items.push(cloneDraft(template, items.map((item) => item.name)));
  return items;
}

export type GenericDraft = {
  builderName: string;
  title: string;
  purpose: string;
  location: string;
  deadline: string;
  coverUrl: string;
  milestones: MilestoneDraft[];
};

export type GenericIssue = { step: 1 | 2; field: string; message: string };

export function firstGenericIssue(draft: GenericDraft, through: 1 | 2 = 2, now = Date.now()): GenericIssue | null {
  if (through >= 1) {
    if (draft.title.trim().length < 2) return { step: 1, field: "title", message: "Enter a title." };
    if (draft.title.trim().length > 80) return { step: 1, field: "title", message: "The title must be 80 characters or fewer." };
    if (draft.purpose.trim().length < 10) return { step: 1, field: "purpose", message: "Describe the campaign in a sentence or two." };
    if (draft.builderName.trim().length < 2) return { step: 1, field: "builderName", message: "Enter your name." };
    if (draft.builderName.trim().length > 80) return { step: 1, field: "builderName", message: "Name must be 80 characters or fewer." };
    if (draft.location.trim().length > 80) return { step: 1, field: "location", message: "Location must be 80 characters or fewer." };
    if (draft.deadline.trim()) {
      const deadline = deadlineIssue(draft.deadline, now);
      if (deadline) return { step: 1, field: "deadline", message: deadline };
    }
    if (draft.coverUrl.trim() && isDataUrl(draft.coverUrl)) {
      if (!isSafeDataImage(draft.coverUrl)) return { step: 1, field: "coverUrl", message: COVER_IMAGE_MESSAGE };
    } else if (draft.coverUrl.trim()) {
      const cover = httpUrlMessage(draft.coverUrl, "Cover image URL must be an http(s) URL.", "Cover image URL");
      if (cover) return { step: 1, field: "coverUrl", message: cover };
    }
  }
  if (through >= 2) {
    if (draft.milestones.length < 1) return { step: 2, field: "milestones", message: "Add at least one spot." };
    if (draft.milestones.length > 10) return { step: 2, field: "milestones", message: "A campaign can have at most 10 milestones." };
    for (const [index, item] of draft.milestones.entries()) {
      if (item.name.trim().length < 2) return { step: 2, field: `ms-${index}-name`, message: "Enter a spot name." };
      if (item.name.trim().length > 80) return { step: 2, field: `ms-${index}-name`, message: "Spot names must be 80 characters or fewer." };
      const priceIssue = campaignUsdcIssue(item.priceUsdc, "price");
      if (priceIssue) return { step: 2, field: `ms-${index}-price`, message: priceIssue };
      if (item.releaseCondition.trim().length < 4) return { step: 2, field: `ms-${index}-condition`, message: "Describe when this milestone is released." };
      if (item.proofTypes.length === 0) return { step: 2, field: `ms-${index}-proof`, message: "Choose at least one type of proof." };
    }
  }
  return null;
}

export function locateGenericError(message: string, field?: string): { step: 1 | 2; field: string } {
  if (field) {
    if (field.startsWith("spot-")) return { step: 2, field: field.replace(/^spot-(\d+)-price$/, "ms-$1-price") };
    if (field === "spots") return { step: 2, field: "milestones" };
    return { step: 1, field };
  }
  const text = message.toLowerCase();
  if (text.includes("milestone") || text.includes("spot") || text.includes("proof") || text.includes("usdc")) return { step: 2, field: "ms-0-name" };
  if (text.includes("title")) return { step: 1, field: "title" };
  if (text.includes("name")) return { step: 1, field: "builderName" };
  if (text.includes("deadline")) return { step: 1, field: "deadline" };
  return { step: 1, field: "title" };
}
