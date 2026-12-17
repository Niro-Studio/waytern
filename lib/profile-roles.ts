export const PROFILE_ROLES = ["individual", "community", "sponsor"] as const;
export type ProfileRole = (typeof PROFILE_ROLES)[number];
