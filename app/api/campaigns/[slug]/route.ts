import { jsonError, readJson } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { updateCampaign } from "@/lib/domain/campaign-edit";
import { liveProbe } from "@/lib/domain/live";
import { requireSession } from "@/lib/domain/session";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const address = requireSession(request);
    const { slug } = await context.params;
    const result = await updateCampaign(getDb(), { slug, address, body: await readJson(request) }, liveProbe());
    return Response.json({ slug: result.campaign.slug, locked: result.locked });
  } catch (error) {
    return jsonError(error);
  }
}
