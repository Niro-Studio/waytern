import { jsonError } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { cancelCampaign } from "@/lib/domain/campaign-edit";
import { liveProbe } from "@/lib/domain/live";
import { requireSession } from "@/lib/domain/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const address = requireSession(request);
    const { slug } = await context.params;
    const campaign = await cancelCampaign(getDb(), { slug, address }, liveProbe());
    return Response.json({ slug: campaign.slug, status: campaign.status });
  } catch (error) {
    return jsonError(error);
  }
}
