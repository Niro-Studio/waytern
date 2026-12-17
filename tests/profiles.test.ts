import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { GET as getProfileRoute } from "@/app/api/profiles/[address]/route";
import { PUT as putMe } from "@/app/api/profiles/me/route";
import { getProfile, parseProfile, upsertProfile } from "@/lib/domain/profiles";
import { createSessionToken, SESSION_COOKIE } from "@/lib/domain/session";
import { APP } from "@/lib/i18n-app";
import { localizeError } from "@/lib/i18n-errors";
import { db, syncErrorCode } from "./helpers";

const valid = { role: "sponsor", displayName: "Acme Labs", bio: "We back builders.", avatarUrl: "https://example.com/a.png", websiteUrl: "https://example.com", xHandle: "acme_labs" };

function put(body: unknown, address?: string) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (address) headers.cookie = `${SESSION_COOKIE}=${createSessionToken(address)}`;
  return putMe(new Request("http://localhost/api/profiles/me", { method: "PUT", headers, body: JSON.stringify(body) }));
}

describe("profile validation", () => {
  it("accepts a complete profile and blank optional fields", () => {
    expect(parseProfile(valid).displayName).toBe("Acme Labs");
    const minimal = parseProfile({ role: "individual", displayName: "Ana", bio: "", avatarUrl: "", websiteUrl: " ", xHandle: "" });
    expect(minimal.bio).toBeUndefined();
    expect(minimal.avatarUrl).toBeUndefined();
    expect(minimal.xHandle).toBeUndefined();
  });

  it.each([
    ["unknown role", { role: "admin" }],
    ["short name", { displayName: "A" }],
    ["long name", { displayName: "x".repeat(61) }],
    ["long bio", { bio: "x".repeat(281) }],
    ["http avatar", { avatarUrl: "http://example.com/a.png" }],
    ["javascript website", { websiteUrl: "javascript:alert(1)" }],
    ["handle with @", { xHandle: "@acme" }],
    ["handle too long", { xHandle: "a".repeat(16) }],
    ["handle with symbols", { xHandle: "ac-me" }],
  ])("rejects %s", (_name, patch) => {
    expect(syncErrorCode(() => parseProfile({ ...valid, ...patch }))).toBeTruthy();
  });

  it("has Spanish text for every validation message", () => {
    for (const message of [
      "Choose a role.",
      "Enter a name of at least 2 characters.",
      "The avatar must be an https URL.",
      "Enter the X handle without @, up to 15 letters, numbers or underscores.",
    ]) {
      expect(localizeError(message, "es")).not.toBe(message);
    }
    expect(Object.keys(APP.es.profile.roles)).toEqual(Object.keys(APP.en.profile.roles));
  });
});

describe("profile endpoints", () => {
  it("needs a session to save", async () => {
    expect((await put(valid)).status).toBe(401);
  });

  it("saves only the session address and ignores an address in the body", async () => {
    const me = Keypair.random().publicKey();
    const victim = Keypair.random().publicKey();
    const response = await put({ ...valid, address: victim }, me);
    expect(response.status).toBe(200);
    expect(await getProfile(db, me)).toMatchObject({ displayName: "Acme Labs", role: "sponsor" });
    expect(await getProfile(db, victim)).toBeNull();
  });

  it("updates in place and serves the public profile", async () => {
    const me = Keypair.random().publicKey();
    await upsertProfile(db, me, parseProfile(valid));
    await upsertProfile(db, me, parseProfile({ ...valid, displayName: "Acme Two" }));
    const response = await getProfileRoute(new Request("http://localhost"), { params: Promise.resolve({ address: me }) });
    expect(response.status).toBe(200);
    expect(((await response.json()) as { profile: { displayName: string } }).profile.displayName).toBe("Acme Two");
  });

  it("answers 404 for no profile and 400 for a bad address", async () => {
    const none = await getProfileRoute(new Request("http://localhost"), { params: Promise.resolve({ address: Keypair.random().publicKey() }) });
    expect(none.status).toBe(404);
    const bad = await getProfileRoute(new Request("http://localhost"), { params: Promise.resolve({ address: "x" }) });
    expect(bad.status).toBe(400);
  });

  it("returns a 400 for a bad body", async () => {
    expect((await put({ ...valid, xHandle: "@x" }, Keypair.random().publicKey())).status).toBe(400);
  });
});
