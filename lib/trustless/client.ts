import { getNetwork } from "@/lib/config";
import { AppError } from "@/lib/errors";
import { SPONSORING_PREVIEW_NOTE } from "@/lib/present";

export class TrustlessWorkError extends AppError {
  readonly upstreamStatus: number;

  constructor(message: string, upstreamStatus: number) {
    super("TRUSTLESS_WORK_ERROR", message, upstreamStatus >= 500 ? 502 : 400);
    this.upstreamStatus = upstreamStatus;
  }
}

function apiKey(): string {
  const key = process.env.TRUSTLESS_WORK_API_KEY?.trim();
  if (!key) {
    console.error("TRUSTLESS_WORK_API_KEY_MISSING");
    throw new AppError(
      "TRUSTLESS_WORK_API_KEY_MISSING",
      SPONSORING_PREVIEW_NOTE,
      503,
    );
  }
  return key;
}

function publicMessage(payload: unknown, status: number): string {
  if (!payload || typeof payload !== "object") {
    return `Trustless Work returned HTTP ${status}.`;
  }
  const record = payload as Record<string, unknown>;
  const candidate = record.message ?? record.detail ?? record.error ?? record.title;
  const text = typeof candidate === "string" ? candidate : "";
  const key = process.env.TRUSTLESS_WORK_API_KEY?.trim();
  const withoutKey = key ? text.split(key).join("[redacted]") : text;
  const cleaned = withoutKey.replace(/x-api-key[\s:=]*\S*/gi, "[redacted]").slice(0, 500);
  return cleaned || `Trustless Work returned HTTP ${status}.`;
}

export function unsignedXdrFrom(payload: Record<string, unknown>): string {
  if (payload.status === "ERROR" || payload.status === "error") {
    throw new TrustlessWorkError(publicMessage(payload, 400), 400);
  }
  const xdr = payload.unsignedTransaction ?? payload.unsignedXdr;
  if (typeof xdr !== "string" || xdr.length < 20) {
    throw new TrustlessWorkError("Trustless Work did not return an unsigned transaction.", 502);
  }
  return xdr;
}

export async function trustlessRequest(
  method: "POST" | "PUT",
  path: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const network = getNetwork();
  const response = await fetch(new URL(path.replace(/^\//, ""), `${network.trustlessWorkApiUrl}/`), {
    method,
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "x-api-key": apiKey(),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = { message: text.slice(0, 300) };
    }
  }
  if (!response.ok) {
    throw new TrustlessWorkError(publicMessage(payload, response.status), response.status);
  }
  if (!payload || typeof payload !== "object") {
    throw new TrustlessWorkError("Trustless Work returned an empty response.", 502);
  }
  return payload as Record<string, unknown>;
}

export async function buildUnsignedTransaction(path: string, body: Record<string, unknown>): Promise<string> {
  const payload = await trustlessRequest("POST", path, body);
  return unsignedXdrFrom(payload);
}

function contractIdFromIndexer(payload: Record<string, unknown>): string | undefined {
  const saved = payload.savedEscrow ?? payload.escrow ?? payload.data;
  if (!saved || typeof saved !== "object") return undefined;
  const contractId = (saved as { contractId?: unknown }).contractId;
  return typeof contractId === "string" && contractId.startsWith("C") ? contractId : undefined;
}

/** v1 indexes an externally submitted transaction. v2 does this automatically; this call is a no-op there. */
export async function indexTransaction(hash: string): Promise<string | undefined> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const payload = await indexOnce(hash);
      return contractIdFromIndexer(payload);
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 750 * attempt));
    }
  }
  if (lastError instanceof Error) throw lastError;
  throw new TrustlessWorkError("Trustless Work did not index the transaction.", 502);
}

async function indexOnce(hash: string): Promise<Record<string, unknown>> {
  try {
    return await trustlessRequest("PUT", "/indexer/update-from-txhash", { txHash: hash });
  } catch (error) {
    if (error instanceof TrustlessWorkError && (error.upstreamStatus === 404 || error.upstreamStatus === 405)) {
      return trustlessRequest("POST", "/indexer/update-from-txhash", { txHash: hash });
    }
    throw error;
  }
}
