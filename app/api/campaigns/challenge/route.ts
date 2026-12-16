import { jsonError, readJson } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { issueOwnershipChallenge } from "@/lib/domain/ownership";
import { AppError } from "@/lib/errors";
import { assertPublicKey } from "@/lib/stellar/addresses";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const raw =
      body && typeof body === "object" && "builderAddress" in body
        ? String((body as { builderAddress?: unknown }).builderAddress ?? "")
        : "";
    let builderAddress: string;
    try {
      builderAddress = assertPublicKey(raw, "Builder address");
    } catch {
      throw new AppError("INVALID_ADDRESS", "Enter a valid Stellar address (starts with G, 56 characters).", 400);
    }
    return Response.json(await issueOwnershipChallenge(getDb(), builderAddress));
  } catch (error) {
    return jsonError(error);
  }
}
