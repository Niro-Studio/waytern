import { createHmac, timingSafeEqual } from "node:crypto";
import { AppError } from "@/lib/errors";
import { assertPublicKey } from "@/lib/stellar/addresses";
import { secret } from "@/lib/domain/ownership";

export const SESSION_COOKIE = "wt_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

function sign(address: string, expiresAt: number): string {
  // The label keeps a session signature from ever being valid as an ownership challenge token.
  return createHmac("sha256", secret()).update(`waytern-session.${address}.${expiresAt}`).digest("base64url");
}

/** `address.expiresAtMs.signature`. Stateless: the cookie is the whole session. */
export function createSessionToken(address: string, now = Date.now()): string {
  const expiresAt = now + SESSION_TTL_SECONDS * 1000;
  return `${address}.${expiresAt}.${sign(address, expiresAt)}`;
}

/** The address a valid, unexpired token was issued to. Anything else is null. */
export function readSessionToken(token: string | null | undefined, now = Date.now()): string | null {
  if (!token) return null;
  const [address, expires, signature, ...rest] = token.split(".");
  if (!address || !expires || !signature || rest.length > 0 || !/^\d{10,16}$/.test(expires)) return null;
  const expiresAt = Number(expires);
  const expected = Buffer.from(sign(address, expiresAt));
  const presented = Buffer.from(signature);
  if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) return null;
  if (expiresAt <= now) return null;
  try {
    return assertPublicKey(address, "Session address");
  } catch {
    return null;
  }
}

function cookieValue(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=") || null;
  }
  return null;
}

export function sessionAddress(request: Request, now = Date.now()): string | null {
  return readSessionToken(cookieValue(request.headers.get("cookie"), SESSION_COOKIE), now);
}

/** Guard for write endpoints. Returns the signed-in address or throws 401. */
export function requireSession(request: Request, now = Date.now()): string {
  const address = sessionAddress(request, now);
  if (!address) throw new AppError("UNAUTHENTICATED", "Sign in with your wallet to do this.", 401);
  return address;
}

/** Guard for endpoints that act as one wallet. 401 without a session, 403 when the session belongs to another address. */
export function requireSessionFor(request: Request, address: string, now = Date.now()): string {
  const signedIn = requireSession(request, now);
  if (signedIn !== address) {
    throw new AppError("SESSION_MISMATCH", "Sign in with the wallet you are acting as.", 403);
  }
  return signedIn;
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}
