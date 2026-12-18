import { signWithFreighter } from "@/components/wallet";
import type { EscrowAction } from "@/lib/trustless/payloads";

export type NetworkProps = {
  name: "testnet" | "mainnet";
  passphrase: string;
  usdcCode: string;
  usdcIssuer: string;
};

export type CodedError = Error & { code?: string };

type SessionEnsurer = (address: string) => Promise<boolean>;
let ensureSession: SessionEnsurer | null = null;

/** The session provider registers how to run the wallet sign-in, so API calls can start it when the session is missing. */
export function registerSessionEnsurer(fn: SessionEnsurer | null): void {
  ensureSession = fn;
}

async function send(url: string, body: Record<string, unknown>): Promise<{ response: Response; payload: { error?: { code?: string; message?: string } } }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { response, payload: (await response.json()) as { error?: { code?: string; message?: string } } };
}

/**
 * POST JSON. When the server says there is no wallet session (401) or it belongs to another wallet (403),
 * the existing wallet sign-in runs once for the acting address and the request is retried.
 */
export async function postJson(url: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  let { response, payload } = await send(url, body);
  const actor = typeof body.signer === "string" ? body.signer : typeof body.sponsorAddress === "string" ? body.sponsorAddress : null;
  const needsSession = payload.error?.code === "UNAUTHENTICATED" || payload.error?.code === "SESSION_MISMATCH";
  if (!response.ok && needsSession && actor && ensureSession) {
    const signedIn = await ensureSession(actor);
    if (!signedIn) {
      // A coded error so the escrow flow does not mistake a closed sign-in for a closed signing prompt and cancel the step.
      const error = new Error("Sign in with your wallet to do this.") as CodedError;
      error.code = "SIGN_IN_REQUIRED";
      throw error;
    }
    ({ response, payload } = await send(url, body));
  }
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
