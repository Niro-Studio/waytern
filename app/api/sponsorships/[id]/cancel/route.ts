import { z } from "zod";
import { ESCROW_ACTIONS } from "@/lib/trustless/payloads";
import { jsonError, parseBody, readJson } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { requireSessionFor } from "@/lib/domain/session";
import { cancelSignature } from "@/lib/domain/reserve";

export const dynamic = "force-dynamic";

const schema = z.object({
  signer: z.string().trim().min(56).max(56),
  step: z.enum(ESCROW_ACTIONS),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = parseBody(schema, await readJson(request));
    requireSessionFor(request, body.signer);
    const result = await cancelSignature(getDb(), { sponsorshipId: id, signer: body.signer, step: body.step });
    return Response.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
