import { z } from "zod";
import { ESCROW_ACTIONS } from "@/lib/trustless/payloads";
import { jsonError, parseBody, readJson } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { requireSessionFor } from "@/lib/domain/session";
import { prepareEscrowAction } from "@/lib/domain/escrow-flow";
import { livePrepareDeps } from "@/lib/domain/live";

export const dynamic = "force-dynamic";

const schema = z.object({
  signer: z.string().trim().min(56).max(56),
  action: z.enum(ESCROW_ACTIONS),
  evidenceUrl: z.string().trim().optional(),
  evidenceNote: z.string().trim().max(280, "The note must be 280 characters or fewer.").optional(),
  disputeReason: z.string().trim().max(500, "The reason must be 500 characters or fewer.").optional(),
  resolution: z.enum(["refund", "release"]).optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = parseBody(schema, await readJson(request));
    requireSessionFor(request, body.signer);
    const prepared = await prepareEscrowAction(
      getDb(),
      { sponsorshipId: id, action: body.action, signer: body.signer, evidenceUrl: body.evidenceUrl, evidenceNote: body.evidenceNote, disputeReason: body.disputeReason, resolution: body.resolution },
      livePrepareDeps(),
    );
    return Response.json(prepared);
  } catch (error) {
    return jsonError(error);
  }
}
