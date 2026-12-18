import type { OraclePrices } from "@/lib/stellar/reflector-math";

const CLIENT_TTL_MS = 5 * 60 * 1000;
let inflight: { at: number; promise: Promise<OraclePrices | null> } | null = null;

/** Shared browser read of /api/oracle/prices. One request per five minutes, however many components ask. */
export function loadOraclePrices(): Promise<OraclePrices | null> {
  if (!inflight || Date.now() - inflight.at > CLIENT_TTL_MS) {
    const promise = fetch("/api/oracle/prices")
      .then((response) => (response.ok ? (response.json() as Promise<OraclePrices>) : null))
      .catch(() => null);
    inflight = { at: Date.now(), promise };
  }
  return inflight.promise;
}
