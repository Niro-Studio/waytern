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

function redact(text: string): string {
  const key = process.env.TRUSTLESS_WORK_API_KEY?.trim();
  const withoutKey = key ? text.split(key).join("[redacted]") : text;
  return withoutKey.replace(/x-api-key[\s:=]*\S*/gi, "[redacted]");
}

/** One short line for a validation detail: a string, or an object such as { field, message } / { path, msg }. */
function detailText(item: unknown): string {
  if (typeof item === "string") return item;
  if (item && typeof item === "object") {
    const record = item as Record<string, unknown>;
    const where = [record.field, record.property, record.path, record.instancePath].find((value) => typeof value === "string" || Array.isArray(value));
    const what = [record.message, record.msg, record.error, record.reason].find((value) => typeof value === "string");
    const constraints = record.constraints && typeof record.constraints === "object" ? Object.values(record.constraints as Record<string, unknown>).filter((value) => typeof value === "string").join(", ") : "";
    const place = Array.isArray(where) ? where.join(".") : (where as string | undefined);
    const text = [place, what ?? (constraints || undefined)].filter(Boolean).join(": ");
    if (text) return text;
    try {
      return JSON.stringify(item);
    } catch {
      return "";
    }
  }
  return "";
}

function detailLines(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(detailText).filter(Boolean);
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).map(([field, detail]) => {
      const text = Array.isArray(detail) ? detail.map(detailText).filter(Boolean).join(", ") : detailText(detail);
      return text ? `${field}: ${text}` : field;
    });
  }
  const text = detailText(value);
  return text ? [text] : [];
}

/** The Trustless Work error as one safe line: the headline plus any validation details, with the API key removed. */
function publicMessage(payload: unknown, status: number): string {
  if (!payload || typeof payload !== "object") {
    return `Trustless Work returned HTTP ${status}.`;
  }
  const record = payload as Record<string, unknown>;
  const headline = [record.message, record.detail, record.error, record.title].find((value): value is string => typeof value === "string" && value.length > 0) ?? "";
  const details = [record.errors, record.issues, record.details, Array.isArray(record.message) ? record.message : undefined]
    .flatMap(detailLines)
    .filter((line) => line !== headline);
  const unique = [...new Set(details)].slice(0, 8);
  const text = unique.length > 0 ? `${headline || `HTTP ${status}`} (${unique.join("; ")})` : headline;
  return redact(text).slice(0, 500) || `Trustless Work returned HTTP ${status}.`;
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
