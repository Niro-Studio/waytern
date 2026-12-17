import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { POST as challengeRoute } from "@/app/api/auth/challenge/route";
import { POST as logoutRoute } from "@/app/api/auth/logout/route";
import { POST as verifyRoute } from "@/app/api/auth/verify/route";
import { issueOwnershipChallenge } from "@/lib/domain/ownership";
import {
  createSessionToken,
  readSessionToken,
  requireSession,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  sessionAddress,
} from "@/lib/domain/session";
import { signIn } from "@/lib/domain/session-login";
import { db, errorCode, syncErrorCode } from "./helpers";

const post = (path: string, body: unknown) =>
  new Request(`http://localhost${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

const sign = (keypair: Keypair, message: string) => Buffer.from(keypair.signMessage(message)).toString("base64");
const withCookie = (token: string) => new Request("http://localhost/x", { headers: { cookie: `${SESSION_COOKIE}=${token}` } });

describe("sign in with Stellar", () => {
  it("issues a session for a valid signature and sets a hardened 7 day cookie", async () => {
    const wallet = Keypair.random();
    const challenge = (await (await challengeRoute(post("/api/auth/challenge", { address: wallet.publicKey() }))).json()) as {
      message: string;
      token: string;
    };
    const response = await verifyRoute(
      post("/api/auth/verify", { address: wallet.publicKey(), message: challenge.message, token: challenge.token, signature: sign(wallet, challenge.message) }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { address: string; profile: unknown };
    expect(body.address).toBe(wallet.publicKey());
    expect(body.profile).toBeNull();
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`${SESSION_COOKIE}=`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain(`Max-Age=${SESSION_TTL_SECONDS}`);
    expect(SESSION_TTL_SECONDS).toBe(7 * 24 * 60 * 60);
    const token = cookie.split(";")[0]!.split("=").slice(1).join("=");
    expect(sessionAddress(withCookie(token))).toBe(wallet.publicKey());
  });

  it("refuses a signature from another wallet and sets no cookie", async () => {
    const wallet = Keypair.random();
    const challenge = await issueOwnershipChallenge(db, wallet.publicKey());
    const response = await verifyRoute(
      post("/api/auth/verify", {
        address: wallet.publicKey(),
        message: challenge.message,
        token: challenge.token,
        signature: sign(Keypair.random(), challenge.message),
      }),
    );
    expect(response.status).toBe(400);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("refuses a reused signature", async () => {
    const wallet = Keypair.random();
    const challenge = await issueOwnershipChallenge(db, wallet.publicKey());
    const proof = { message: challenge.message, token: challenge.token, signature: sign(wallet, challenge.message) };
    await signIn(db, wallet.publicKey(), proof);
    expect(await errorCode(() => signIn(db, wallet.publicKey(), proof))).toBe("OWNERSHIP_REPLAY");
  });

  it("refuses an expired challenge", async () => {
    const wallet = Keypair.random();
    const challenge = await issueOwnershipChallenge(db, wallet.publicKey());
    const later = new Date(Date.now() + 60 * 60 * 1000);
    const code = await errorCode(() => signIn(db, wallet.publicKey(), { message: challenge.message, token: challenge.token, signature: sign(wallet, challenge.message) }, later));
    expect(code).toBe("OWNERSHIP_EXPIRED");
  });

  it("rejects a malformed address at the challenge step", async () => {
    const response = await challengeRoute(post("/api/auth/challenge", { address: "nope" }));
    expect(response.status).toBe(400);
  });

  it("expires the session token after 7 days and rejects tampering", () => {
    const address = Keypair.random().publicKey();
    const now = Date.now();
    const token = createSessionToken(address, now);
    expect(readSessionToken(token, now + 1000)).toBe(address);
    expect(readSessionToken(token, now + SESSION_TTL_SECONDS * 1000 + 1)).toBeNull();
    const [, expires, signature] = token.split(".");
    const other = Keypair.random().publicKey();
    expect(readSessionToken(`${other}.${expires}.${signature}`, now)).toBeNull();
    expect(readSessionToken(`${address}.${Number(expires) + 1000}.${signature}`, now)).toBeNull();
    expect(readSessionToken("garbage", now)).toBeNull();
    expect(readSessionToken(null, now)).toBeNull();
  });

  it("requireSession answers 401 without a valid cookie", () => {
    expect(syncErrorCode(() => requireSession(new Request("http://localhost/x")))).toBe("UNAUTHENTICATED");
    expect(syncErrorCode(() => requireSession(withCookie("bad.token.value")))).toBe("UNAUTHENTICATED");
    const address = Keypair.random().publicKey();
    expect(requireSession(withCookie(createSessionToken(address)))).toBe(address);
  });

  it("logout clears the cookie", async () => {
    const response = await logoutRoute();
    expect(response.headers.get("set-cookie")).toMatch(/Max-Age=0/);
  });
});
