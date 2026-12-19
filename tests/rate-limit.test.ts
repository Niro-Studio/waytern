import { beforeEach, describe, expect, it } from "vitest";
import { checkRate, clientKey, resetRateLimits, ruleFor } from "@/lib/rate-limit";

beforeEach(() => resetRateLimits());

describe("rate limiting", () => {
  it("allows up to the limit and then blocks with a retry time", () => {
    const rule = { limit: 3, windowMs: 60_000 };
    const results = [0, 1, 2, 3].map(() => checkRate("write:1.1.1.1", rule, 1_000));
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results[3]!.retryAfterSeconds).toBe(60);
  });

  it("opens a new window and keeps clients apart", () => {
    const rule = { limit: 1, windowMs: 1_000 };
    expect(checkRate("a", rule, 0).allowed).toBe(true);
    expect(checkRate("a", rule, 500).allowed).toBe(false);
    expect(checkRate("b", rule, 500).allowed).toBe(true);
    expect(checkRate("a", rule, 1_500).allowed).toBe(true);
  });

  it("limits writes, with a stricter budget for sign in, and never reads", () => {
    expect(ruleFor("GET", "/api/oracle/prices")).toBeNull();
    expect(ruleFor("POST", "/api/auth/verify")?.group).toBe("auth");
    expect(ruleFor("POST", "/api/sponsorships/x/prepare")?.group).toBe("write");
    expect(ruleFor("POST", "/api/auth/verify")!.rule.limit).toBeLessThan(ruleFor("POST", "/api/spots/x/reserve")!.rule.limit);
  });

  it("reads the client from the forwarding headers", () => {
    expect(clientKey(new Headers({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("9.9.9.9");
    expect(clientKey(new Headers())).toBe("unknown");
  });
});
