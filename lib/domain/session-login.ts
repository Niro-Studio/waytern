import type { Database } from "@/lib/db/client";
import type { OwnershipProof } from "@/lib/domain/campaigns";
import { verifyOwnershipProof } from "@/lib/domain/ownership";
import { getProfile, type ProfileView } from "@/lib/domain/profiles";
import { createSessionToken } from "@/lib/domain/session";

/** Verifies the wallet signature (single use) and issues the session token for that address. */
export async function signIn(
  db: Database,
  address: string,
  proof: OwnershipProof,
  now = new Date(),
): Promise<{ token: string; profile: ProfileView | null }> {
  await verifyOwnershipProof(db, address, proof, now);
  return { token: createSessionToken(address, now.getTime()), profile: await getProfile(db, address) };
}
