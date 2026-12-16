import { jsonError, readJson } from "@/lib/api";
import { getNetworkName } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { createCampaign, parseCreateCampaign } from "@/lib/domain/campaigns";
import { verifyOwnershipProof } from "@/lib/domain/ownership";
import { listCampaignCards } from "@/lib/domain/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cards = await listCampaignCards(getDb());
    return Response.json({
      campaigns: cards.map((campaign) => ({
        slug: campaign.slug,
        eventName: campaign.eventName,
        isExample: campaign.isExample,
        network: campaign.network,
        progress: campaign.progress,
      })),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const { input, ownership } = parseCreateCampaign(body);
    await verifyOwnershipProof(getDb(), input.builderAddress, ownership);
    const created = await createCampaign(getDb(), input, { network: getNetworkName(), isExample: false });
    return Response.json({ slug: created.campaign.slug, id: created.campaign.id }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
