import type { CampaignType } from "@/lib/categories";

export const SURFACES = ["laptop", "suitcase", "tshirt", "jacket", "banner", "lanyard"] as const;
export type SponsorSurface = (typeof SURFACES)[number];

const BY_TYPE: Record<CampaignType, SponsorSurface[]> = {
  individual: ["laptop", "suitcase", "tshirt", "jacket"],
  community: ["banner", "lanyard", "tshirt", "laptop", "suitcase"],
};

/** The things a campaign of this type can offer to carry its sponsors on. */
export function surfacesFor(type: CampaignType): SponsorSurface[] {
  return BY_TYPE[type];
}

export function isSurface(value: unknown): value is SponsorSurface {
  return typeof value === "string" && (SURFACES as readonly string[]).includes(value);
}

/** A small fixed tilt between -2 and 2 degrees, the same on every render for the same spot. */
export function tiltFor(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return ((hash % 401) - 200) / 100;
}
