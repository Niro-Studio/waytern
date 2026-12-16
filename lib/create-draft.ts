import { campaignUsdcIssue, toCents } from "@/lib/money";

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
