import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const ADMIN_COOKIE = "wt_admin";
export const ADMIN_TTL_SECONDS = 8 * 60 * 60;

/** The configured secret, or null when the backoffice is switched off (unset or blank). */
export function adminSecret(): string | null {
  const value = process.env.ADMIN_DISPUTES_SECRET?.trim();
  return value ? value : null;
}

export function isAdminConfigured(): boolean {
  return adminSecret() !== null;
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Constant-time comparison. Both sides are hashed first so the lengths always match. */
export function secretMatches(presented: unknown, expected: string | null = adminSecret()): boolean {
  if (!expected || typeof presented !== "string" || presented.length === 0) return false;
  return timingSafeEqual(digest(presented), digest(expected));
}

/** Signing key: the ownership secret when set, otherwise the admin secret. The admin secret is always mixed in, so rotating it signs everyone out. */
function sign(expiresAt: number, expected: string): string {
  const base = process.env.OWNERSHIP_CHALLENGE_SECRET?.trim() || expected;
  return createHmac("sha256", base).update(`waytern-admin-disputes.${expiresAt}.${digest(expected).toString("hex")}`).digest("base64url");
}

export function createAdminToken(now = Date.now()): string | null {
  const expected = adminSecret();
  if (!expected) return null;
  const expiresAt = now + ADMIN_TTL_SECONDS * 1000;
  return `${expiresAt}.${sign(expiresAt, expected)}`;
}

export function readAdminToken(token: string | null | undefined, now = Date.now()): boolean {
  const expected = adminSecret();
  if (!expected || !token) return false;
  const [expires, signature, ...rest] = token.split(".");
  if (!expires || !signature || rest.length > 0 || !/^\d{10,16}$/.test(expires)) return false;
  const expiresAt = Number(expires);
  const good = Buffer.from(sign(expiresAt, expected));
  const presented = Buffer.from(signature);
  if (presented.length !== good.length || !timingSafeEqual(presented, good)) return false;
  return expiresAt > now;
}

function cookieValue(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=") || null;
  }
  return null;
}

/** True only when the backoffice is configured and the request carries a valid admin cookie. */
export function isAdminRequest(request: Request, now = Date.now()): boolean {
  return readAdminToken(cookieValue(request.headers.get("cookie"), ADMIN_COOKIE), now);
}

function flags(): string {
  return `Path=/; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}

export function adminCookie(token: string): string {
  return `${ADMIN_COOKIE}=${token}; Max-Age=${ADMIN_TTL_SECONDS}; ${flags()}`;
}

export function clearedAdminCookie(): string {
  return `${ADMIN_COOKIE}=; Max-Age=0; ${flags()}`;
}

/** Small in-memory throttle for sign-in attempts: 8 failures per 10 minutes per client. */
const failures = new Map<string, { count: number; resetAt: number }>();
const MAX_FAILURES = 8;
const WINDOW_MS = 10 * 60 * 1000;

export function isThrottled(key: string, now = Date.now()): boolean {
  const entry = failures.get(key);
  if (!entry || entry.resetAt <= now) return false;
  return entry.count >= MAX_FAILURES;
}

export function recordFailure(key: string, now = Date.now()): void {
  const entry = failures.get(key);
  if (!entry || entry.resetAt <= now) failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
  else entry.count += 1;
}

export function clearFailures(key: string): void {
  failures.delete(key);
}

export function resetThrottle(): void {
  failures.clear();
}
