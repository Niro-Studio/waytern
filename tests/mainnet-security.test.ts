import { afterEach, describe, expect, it } from "vitest";
import nextConfig from "@/next.config";
import { createOwnershipChallenge, secret } from "@/lib/domain/ownership";
import { createSessionToken, readSessionToken } from "@/lib/domain/session";
import { account, errorCode } from "@/tests/helpers";

const env = { network: process.env.STELLAR_NETWORK, secret: process.env.OWNERSHIP_CHALLENGE_SECRET };
afterEach(() => {
  process.env.STELLAR_NETWORK = env.network ?? "testnet";
  if (env.secret === undefined) delete process.env.OWNERSHIP_CHALLENGE_SECRET;
  else process.env.OWNERSHIP_CHALLENGE_SECRET = env.secret;
});

describe("OWNERSHIP_CHALLENGE_SECRET on Mainnet", () => {
  it("refuses a missing or short secret instead of falling back", async () => {
    process.env.STELLAR_NETWORK = "mainnet";
    delete process.env.OWNERSHIP_CHALLENGE_SECRET;
    expect(await errorCode(async () => secret())).toBe("OWNERSHIP_SECRET_WEAK");
    process.env.OWNERSHIP_CHALLENGE_SECRET = "x".repeat(31);
    expect(await errorCode(async () => secret())).toBe("OWNERSHIP_SECRET_WEAK");
    expect(await errorCode(async () => createOwnershipChallenge(account()))).toBe("OWNERSHIP_SECRET_WEAK");
    expect(await errorCode(async () => createSessionToken(account()))).toBe("OWNERSHIP_SECRET_WEAK");
  });

  it("accepts a 32 character secret and signs sessions with it", () => {
    process.env.STELLAR_NETWORK = "mainnet";
    process.env.OWNERSHIP_CHALLENGE_SECRET = "s".repeat(32);
    expect(secret()).toBe("s".repeat(32));
    const address = account();
    expect(readSessionToken(createSessionToken(address))).toBe(address);
  });

  it("keeps the local fallback on Testnet", () => {
    process.env.STELLAR_NETWORK = "testnet";
    delete process.env.OWNERSHIP_CHALLENGE_SECRET;
    expect(secret().length).toBeGreaterThan(0);
  });
});

describe("HTTP security headers", () => {
  it("hides the framework header and sets the hardening headers on every route", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    const rules = await nextConfig.headers!();
    const all = rules.find((rule) => rule.source === "/:path*");
    const headers = Object.fromEntries((all?.headers ?? []).map((header) => [header.key, header.value]));
    const { "Content-Security-Policy": csp, ...rest } = headers;
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).not.toMatch(/(^|[ ;])\*($|[ ;])/);
    expect(rest).toEqual({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(self), microphone=(), geolocation=()",
    });
  });
});
