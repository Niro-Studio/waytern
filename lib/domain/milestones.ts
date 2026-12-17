import { AppError } from "@/lib/errors";
import { assertHttpUrl } from "@/lib/http";
import { sumCents, formatCents, toCents } from "@/lib/money";
import type { MultiMilestone } from "@/lib/trustless/payloads";

/** What the UI shows for a milestone. Derived from the spot and its open sponsorship, never stored. */
export type MilestoneStatus = "open" | "pending" | "funded" | "proof" | "approved" | "released" | "disputed";

export const MILESTONE_ORDER: MilestoneStatus[] = ["open", "funded", "proof", "approved", "released", "disputed"];

export const EVIDENCE_NOTE_MAX = 280;
export const DISPUTE_REASON_MIN = 10;
export const DISPUTE_REASON_MAX = 500;
export const RECOGNITION_NOTE_MAX = 140;

export function milestoneStatus(
  spotStatus: string,
  sponsorship: { evidenceSubmittedAt?: string | Date | null; evidenceUrl?: string | null; disputedAt?: string | Date | null } | null,
): MilestoneStatus {
  if (!sponsorship) return spotStatus === "pending" ? "pending" : "open";
  if (spotStatus === "disbursed") return "released";
  if (sponsorship.disputedAt) return "disputed";
  if (spotStatus === "approved") return "approved";
  if (spotStatus === "funded") return sponsorship.evidenceSubmittedAt || sponsorship.evidenceUrl ? "proof" : "funded";
  if (spotStatus === "pending") return "pending";
  return "open";
}

export function milestoneTone(status: MilestoneStatus): "available" | "reserved" | "funded" | "released" | "disputed" {
  if (status === "open") return "available";
  if (status === "pending") return "reserved";
  if (status === "released") return "released";
  if (status === "disputed") return "disputed";
  return "funded";
}

/** The next thing someone has to do, if anything. Used for the account page and for the desk. */
export function nextActionFor(
  status: MilestoneStatus,
  role: "builder" | "sponsor" | null,
): "submit_proof" | "review" | "release" | "resolve" | null {
  if (status === "funded" && role === "builder") return "submit_proof";
  if (status === "proof" && role === "sponsor") return "review";
  if (status === "approved" && role === "sponsor") return "release";
  return null;
}

export type SpotForEscrow = {
  id: string;
  name: string;
  covers: string;
  releaseCondition: string | null;
  priceUsdc: string;
  sortOrder: number;
};

/** One milestone per spot, in campaign order, with the amount and the condition the sponsor agreed to. */
export function buildMultiMilestones(spots: SpotForEscrow[], fallbackCondition: string | null): MultiMilestone[] {
  return [...spots]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((spot) => ({
      description: `${spot.name}: ${spot.releaseCondition ?? fallbackCondition ?? spot.covers}`.slice(0, 280),
      amount: spot.priceUsdc,
    }));
}

export function totalOfSpots(spots: Array<{ priceUsdc: string }>): string {
  return formatCents(sumCents(spots.map((spot) => spot.priceUsdc)));
}

/** A campaign can be funded whole only while no milestone has been taken, and it needs at least two. */
export function canFundWholeCampaign(spotStatuses: string[]): boolean {
  return spotStatuses.length >= 2 && spotStatuses.every((status) => status === "available");
}

export function assertEvidenceNote(note: string | undefined | null): string | null {
  const trimmed = note?.trim();
  if (!trimmed) return null;
  if (trimmed.length > EVIDENCE_NOTE_MAX) {
    throw new AppError("INVALID_NOTE", `The note must be ${EVIDENCE_NOTE_MAX} characters or fewer.`, 400);
  }
  return trimmed;
}

export function assertDisputeReason(reason: string | undefined | null): string {
  const trimmed = reason?.trim() ?? "";
  if (trimmed.length < DISPUTE_REASON_MIN) {
    throw new AppError("INVALID_REASON", `Explain the dispute in at least ${DISPUTE_REASON_MIN} characters.`, 400);
  }
  if (trimmed.length > DISPUTE_REASON_MAX) {
    throw new AppError("INVALID_REASON", `The reason must be ${DISPUTE_REASON_MAX} characters or fewer.`, 400);
  }
  return trimmed;
}

export function assertRecognitionNote(note: string | undefined | null): string | null {
  const trimmed = note?.trim();
  if (!trimmed) return null;
  if (trimmed.length > RECOGNITION_NOTE_MAX) {
    throw new AppError("INVALID_NOTE", `The recognition note must be ${RECOGNITION_NOTE_MAX} characters or fewer.`, 400);
  }
  return trimmed;
}

export function evidenceLink(url: string): string {
  return assertHttpUrl(url, "Acceptance evidence URL");
}

export function sameAmount(a: string, b: string): boolean {
  return toCents(a) === toCents(b);
}

export type WallEntry = {
  key: string;
  address: string;
  name: string | null;
  url: string | null;
  logoUrl: string | null;
  coverage: "full" | "milestones";
  milestones: string[];
  recognition: string | null;
  amountUsdc: string;
  released: boolean;
  /** Filled in by the campaign view: true when this sponsor has a public profile. */
  hasProfile?: boolean;
};

type WallSpot = {
  name: string;
  sponsorGets: string;
  priceUsdc: string;
  status: string;
  sponsorship: {
    sponsorAddress: string;
    sponsorName: string | null;
    sponsorUrl: string | null;
    sponsorLogoUrl: string | null;
    recognitionNote: string | null;
    escrowMode: string;
  } | null;
};

const BACKING = ["funded", "approved", "disbursed"];

/** "Backed by": one entry per sponsor wallet. A multi-release sponsor who took every milestone reads as the full campaign. */
export function buildSponsorWall(spots: WallSpot[]): WallEntry[] {
  const groups = new Map<string, WallSpot[]>();
  for (const spot of spots) {
    if (!spot.sponsorship || !BACKING.includes(spot.status)) continue;
    const key = `${spot.sponsorship.sponsorAddress}:${spot.sponsorship.escrowMode}`;
    groups.set(key, [...(groups.get(key) ?? []), spot]);
  }
  const entries: WallEntry[] = [];
  for (const [key, group] of groups) {
    const first = group[0]?.sponsorship;
    if (!first) continue;
    const full = first.escrowMode === "multi" && group.length === spots.length;
    const notes = group.map((spot) => spot.sponsorship?.recognitionNote?.trim()).filter((note): note is string => Boolean(note));
    const gets = group.map((spot) => spot.sponsorGets.trim()).filter(Boolean);
    entries.push({
      key,
      address: first.sponsorAddress,
      name: first.sponsorName?.trim() || null,
      url: first.sponsorUrl,
      logoUrl: first.sponsorLogoUrl,
      coverage: full ? "full" : "milestones",
      milestones: group.map((spot) => spot.name),
      recognition: notes[0] ?? (gets.length ? gets.join(" · ") : null),
      amountUsdc: formatCents(sumCents(group.map((spot) => spot.priceUsdc))),
      released: group.every((spot) => spot.status === "disbursed"),
    });
  }
  return entries;
}
