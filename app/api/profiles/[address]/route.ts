import { jsonError } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { getProfile } from "@/lib/domain/profiles";
import { AppError } from "@/lib/errors";
import { assertPublicKey } from "@/lib/stellar/addresses";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ address: string }> }) {
  try {
    const { address } = await context.params;
    let key: string;
    try {
      key = assertPublicKey(address, "Address");
    } catch {
      throw new AppError("INVALID_ADDRESS", "Enter a valid Stellar address (starts with G, 56 characters).", 400);
    }
    const profile = await getProfile(getDb(), key);
    if (!profile) throw new AppError("NOT_FOUND", "This address has no profile.", 404);
    return Response.json({ profile });
  } catch (error) {
    return jsonError(error);
  }
}
