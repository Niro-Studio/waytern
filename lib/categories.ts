export type CampaignType = "individual" | "community";
export type Category =
  | "travel_to_event"
  | "education"
  | "equipment"
  | "founder_project"
  | "impact_project"
  | "community_organization"
  | "education_program"
  | "environment";
export type ProofType = "link" | "photo" | "document";

export const TRAVEL: Category = "travel_to_event";
export const PROOF_TYPES: ProofType[] = ["link", "photo", "document"];

export const CATEGORIES_BY_TYPE: Record<CampaignType, Category[]> = {
  individual: ["travel_to_event", "education", "equipment", "founder_project"],
  community: ["impact_project", "community_organization", "education_program", "environment"],
};

export const ALL_CATEGORIES: Category[] = [...CATEGORIES_BY_TYPE.individual, ...CATEGORIES_BY_TYPE.community];

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && (ALL_CATEGORIES as string[]).includes(value);
}

export function isCampaignType(value: unknown): value is CampaignType {
  return value === "individual" || value === "community";
}

export function typeOfCategory(category: Category): CampaignType {
  return CATEGORIES_BY_TYPE.community.includes(category) ? "community" : "individual";
}

export function isTravel(category: string): boolean {
  return category === TRAVEL;
}

/** Safe read of a stored value: unknown values fall back to the original defaults. */
export function normalizeKind(type: string, category: string): { type: CampaignType; category: Category } {
  const cat = isCategory(category) ? category : TRAVEL;
  return { type: isCampaignType(type) ? type : typeOfCategory(cat), category: cat };
}
