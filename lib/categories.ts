export type CampaignType = "individual" | "community";
export type Category =
  | "travel_to_event"
  | "education"
  | "equipment"
  | "founder_project"
  | "impact_project"
  | "community_organization"
  | "education_program"
  | "environment"
  | "other_individual"
  | "other_community";
export type ProofType = "link" | "photo" | "document";

export const TRAVEL: Category = "travel_to_event";
export const PROOF_TYPES: ProofType[] = ["link", "photo", "document"];

/** Reads a stored proof value ("link" or "link,photo") into a clean list in the fixed order. Unknown parts are dropped. */
export function parseProofTypes(value: string | null | undefined): ProofType[] {
  if (!value) return [];
  const wanted = new Set(value.split(",").map((part) => part.trim()));
  return PROOF_TYPES.filter((type) => wanted.has(type));
}

/** The stored form: unique, in the fixed order, comma separated. Empty means no proof type. */
export function serializeProofTypes(types: readonly string[]): string | null {
  const wanted = new Set(types);
  const list = PROOF_TYPES.filter((type) => wanted.has(type));
  return list.length > 0 ? list.join(",") : null;
}

/** Adds or removes one proof type from a selection. The last remaining one cannot be removed: at least one is required. */
export function toggleProofType(current: readonly ProofType[], type: ProofType): ProofType[] {
  if (current.includes(type)) return current.length > 1 ? current.filter((item) => item !== type) : [...current];
  return PROOF_TYPES.filter((item) => item === type || current.includes(item));
}

export const CATEGORIES_BY_TYPE: Record<CampaignType, Category[]> = {
  individual: ["travel_to_event", "education", "equipment", "founder_project", "other_individual"],
  community: ["impact_project", "community_organization", "education_program", "environment", "other_community"],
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
