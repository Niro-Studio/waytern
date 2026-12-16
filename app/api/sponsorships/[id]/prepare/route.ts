import { z } from "zod";
import { jsonError, parseBody, readJson } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { prepareEscrowAction } from "@/lib/domain/escrow-flow";
import { livePrepareDeps } from "@/lib/domain/live";

export const dynamic = "force-dynamic";

const schema = z.object({
  signer: z.string().trim().min(56).max(56),
  action: z.enum(["deploy", "fund", "evidence", "approve", "release"]),
  evidenceUrl: z.string().trim().optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = parseBody(schema, await readJson(request));
    const prepared = await prepareEscrowAction(
      getDb(),
      { sponsorshipId: id, action: body.action, signer: body.signer, evidenceUrl: body.evidenceUrl },
      livePrepareDeps(),
    );
    return Response.json(prepared);
  } catch (error) {
    return jsonError(error);
  }
}
