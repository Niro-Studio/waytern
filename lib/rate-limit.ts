/**
 * Fixed-window rate limiter kept in memory. It is a best-effort brake against bursts and scripted abuse:
 * each server instance counts on its own, so it is not a global quota. It never stores anything about a
 * request except a hashed-free key (client IP plus route group) and a counter, and old windows are dropped.
 */
export type RateRule = { limit: number; windowMs: number };
export type RateResult = { allowed: boolean; remaining: number; retryAfterSeconds: number };

const buckets = new Map<string, { count: number; resetAt: number }>();
const MAX_BUCKETS = 10_000;

export function checkRate(key: string, rule: RateRule, now = Date.now()): RateResult {
  if (buckets.size > MAX_BUCKETS) {
    for (const [stored, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(stored);
    if (buckets.size > MAX_BUCKETS) buckets.clear();
  }
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + rule.windowMs });
    return { allowed: true, remaining: rule.limit - 1, retryAfterSeconds: 0 };
  }
  current.count += 1;
  const allowed = current.count <= rule.limit;
  return {
    allowed,
    remaining: Math.max(0, rule.limit - current.count),
    retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
  };
}

export function resetRateLimits(): void {
  buckets.clear();
}

/** Stricter budget for sign in, then a general budget for every other write. Reads are not limited. */
export function ruleFor(method: string, pathname: string): { group: string; rule: RateRule } | null {
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return null;
  if (pathname.startsWith("/api/auth/")) return { group: "auth", rule: { limit: 20, windowMs: 60_000 } };
  if (pathname.startsWith("/api/admin/")) return { group: "admin", rule: { limit: 10, windowMs: 60_000 } };
  return { group: "write", rule: { limit: 60, windowMs: 60_000 } };
}

export function clientKey(headers: { get(name: string): string | null }): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
