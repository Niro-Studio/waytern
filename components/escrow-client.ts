import { signWithFreighter } from "@/components/wallet";
import type { EscrowAction } from "@/lib/trustless/payloads";

export type NetworkProps = {
  name: "testnet" | "mainnet";
  passphrase: string;
  usdcCode: string;
  usdcIssuer: string;
};

export type CodedError = Error & { code?: string };

export async function postJson(url: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as { error?: { code?: string; message?: string } };
  if (!response.ok) {
    const error = new Error(payload.error?.message ?? "The request failed.") as CodedError;
    error.code = payload.error?.code;
    throw error;
  }
  return payload as Record<string, unknown>;
}

export type StepExtra = { evidenceUrl?: string; evidenceNote?: string; disputeReason?: string; resolution?: "refund" | "release" };

/**
 * One escrow step, the same way for every flow: ask the server for the unsigned transaction, sign it in Freighter,
 * send it back for verification. A wallet that was closed or refused (an error with no server code) frees the step.
 */
export async function signStep(input: {
  sponsorshipId: string;
  action: EscrowAction;
  signer: string;
  network: NetworkProps;
  extra?: StepExtra;
  cancelledMessage: (action: EscrowAction) => string;
}): Promise<{ hash: string; explorerUrl: string; status: string }> {
  const { sponsorshipId, action, signer, network } = input;
  try {
    const prepared = await postJson(`/api/sponsorships/${sponsorshipId}/prepare`, {
      signer,
      action,
      evidenceUrl: input.extra?.evidenceUrl,
      evidenceNote: input.extra?.evidenceNote,
      disputeReason: input.extra?.disputeReason,
      resolution: input.extra?.resolution,
    });
    const signedXdr = await signWithFreighter(String(prepared.unsignedXdr), signer, network.passphrase, network.name);
    const submitted = await postJson(`/api/sponsorships/${sponsorshipId}/submit`, { signer, action, signedXdr });
    return { hash: String(submitted.hash), explorerUrl: String(submitted.explorerUrl), status: String(submitted.status) };
  } catch (caught) {
    const coded = caught as CodedError;
    if (!coded.code) {
      await postJson(`/api/sponsorships/${sponsorshipId}/cancel`, { signer, step: action }).catch(() => undefined);
      throw new Error(input.cancelledMessage(action));
    }
    if ((coded.code === "ACCOUNT_NOT_FOUND" || coded.code === "INSUFFICIENT_XLM") && action === "deploy") {
      await postJson(`/api/sponsorships/${sponsorshipId}/cancel`, { signer, step: "deploy" }).catch(() => undefined);
    }
    throw caught;
  }
}
