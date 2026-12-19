import { after } from "next/server";
import { z } from "zod";
import { ESCROW_ACTIONS } from "@/lib/trustless/payloads";
import { jsonError, parseBody, readJson } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { submitSignedAction } from "@/lib/domain/escrow-flow";
import { liveSubmitDeps } from "@/lib/domain/live";
import { recordSettlement } from "@/lib/domain/registry-recording";

export const dynamic = "force-dynamic";

const schema = z.object({
  signer: z.string().trim().min(56).max(56),
  action: z.enum(ESCROW_ACTIONS),
  signedXdr: z.string().trim().min(20),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = parseBody(schema, await readJson(request));
    const result = await submitSignedAction(
      getDb(),
      { sponsorshipId: id, action: body.action, signer: body.signer, signedXdr: body.signedXdr },
      liveSubmitDeps(),
    );
    if (!result.idempotent && (body.action === "release" || body.action === "resolve")) {
      // Best effort on chain receipt. It runs after the response and can never change the outcome.
      const record = () => recordSettlement(getDb(), id);
      try {
        after(record);
      } catch {
        void record();
      }
    }
    return Response.json({
      idempotent: result.idempotent,
      hash: result.hash,
      explorerUrl: result.explorerUrl,
      status: result.spot.status,
      escrowContractId: result.sponsorship.escrowContractId,
    });
  } catch (error) {
    return jsonError(error);
  }
}
