import { jsonError, readJson } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { issueOwnershipChallenge } from "@/lib/domain/ownership";
import { AppError } from "@/lib/errors";
import { assertPublicKey } from "@/lib/stellar/addresses";

export const dynamic = "force-dynamic";

/** Sign in with Stellar, step 1: a short-lived message for this address to sign. */
export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const raw = body && typeof body === "object" && "address" in body ? String((body as { address?: unknown }).address ?? "") : "";
    let address: string;
    try {
      address = assertPublicKey(raw, "Address");
    } catch {
      throw new AppError("INVALID_ADDRESS", "Enter a valid Stellar address (starts with G, 56 characters).", 400);
    }
    return Response.json(await issueOwnershipChallenge(getDb(), address));
  } catch (error) {
    return jsonError(error);
  }
}
