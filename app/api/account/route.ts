import { assertPublicKey } from "@/lib/stellar/addresses";
import { jsonError } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { loadAccount } from "@/lib/domain/queries";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const address = new URL(request.url).searchParams.get("address") ?? "";
    const account = assertPublicKey(address, "Account");
    return Response.json(await loadAccount(getDb(), account));
  } catch (error) {
    return jsonError(error);
  }
}
