import { z } from "zod";
import { jsonError, parseBody, readJson } from "@/lib/api";
import { isEscrowConfigured } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { liveProbe } from "@/lib/domain/live";
import { reserveSpot } from "@/lib/domain/reserve";
import { AppError } from "@/lib/errors";

export const dynamic = "force-dynamic";

const schema = z.object({ sponsorAddress: z.string().trim().min(56).max(56) });

export async function POST(request: Request, context: { params: Promise<{ spotId: string }> }) {
  try {
    if (!isEscrowConfigured()) {
      throw new AppError("ESCROW_NOT_CONFIGURED", "Escrow not configured yet.", 503);
    }
    const { spotId } = await context.params;
    const body = parseBody(schema, await readJson(request));
    const reserved = await reserveSpot(getDb(), { spotId, sponsorAddress: body.sponsorAddress }, liveProbe());
    return Response.json({
      sponsorshipId: reserved.sponsorship.id,
      status: reserved.spot.status,
      reservedUntil: reserved.sponsorship.reservedUntil.toISOString(),
      approver: reserved.sponsorship.approverAddress,
      releaseSigner: reserved.sponsorship.releaseSignerAddress,
      receiver: reserved.sponsorship.receiverAddress,
      disputeResolver: reserved.sponsorship.disputeResolverAddress,
    });
  } catch (error) {
    return jsonError(error);
  }
}
