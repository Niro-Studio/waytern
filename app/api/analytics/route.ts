import { jsonError } from "@/lib/api";
import { getNetworkName } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { loadAnalytics } from "@/lib/domain/analytics";

export const dynamic = "force-dynamic";

/** Aggregates over Postgres only. Nothing here is estimated or filled in. */
export async function GET() {
  try {
    return Response.json(await loadAnalytics(getDb(), getNetworkName()), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
