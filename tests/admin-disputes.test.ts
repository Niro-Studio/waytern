import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DELETE as signOutRoute, POST as signInRoute } from "@/app/api/admin/disputes/session/route";
import {
  ADMIN_COOKIE,
  createAdminToken,
  isAdminRequest,
  readAdminToken,
  resetThrottle,
  secretMatches,
} from "@/lib/admin/disputes-auth";
import { campaigns, chainTransactions, spots, sponsorships } from "@/lib/db/schema";
import { loadAdminDisputes } from "@/lib/domain/admin-disputes";
import { reserveSpot } from "@/lib/domain/reserve";
import { account, contractId, db, makeCampaign, txHash, zeroProbe } from "@/tests/helpers";

const SECRET = "correct horse battery staple";

function withSecret(value: string | undefined) {
  if (value === undefined) delete process.env.ADMIN_DISPUTES_SECRET;
  else process.env.ADMIN_DISPUTES_SECRET = value;
}

function signIn(secret: unknown, ip = "203.0.113.7"): Request {
  return new Request("http://localhost/api/admin/disputes/session", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ secret }),
  });
}

function cookieOf(response: Response): string {
  return (response.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}

describe("admin disputes session guard", () => {
  const previous = process.env.ADMIN_DISPUTES_SECRET;
  beforeEach(() => resetThrottle());
  afterEach(() => withSecret(previous));

  it("is switched off with a 404 when the secret is unset or blank", async () => {
    for (const value of [undefined, "", "   "]) {
      withSecret(value);
      expect((await signInRoute(signIn(SECRET))).status).toBe(404);
      expect((await signOutRoute()).status).toBe(404);
      expect(createAdminToken()).toBeNull();
      expect(secretMatches(SECRET)).toBe(false);
      expect(secretMatches("")).toBe(false);
    }
  });

  it("rejects a wrong secret with 401 and sets no cookie", async () => {
    withSecret(SECRET);
    for (const wrong of ["nope", SECRET + "x", "", null, 42]) {
      const response = await signInRoute(signIn(wrong));
      expect(response.status).toBe(401);
      expect(response.headers.get("set-cookie")).toBeNull();
    }
  });

  it("accepts the right secret and issues an HttpOnly, SameSite=Lax cookie that unlocks the guard", async () => {
    withSecret(SECRET);
    const response = await signInRoute(signIn(SECRET));
    expect(response.status).toBe(200);
    const header = response.headers.get("set-cookie") ?? "";
    expect(header).toContain(`${ADMIN_COOKIE}=`);
    expect(header).toContain("HttpOnly");
    expect(header).toContain("SameSite=Lax");
    expect(header).not.toContain(SECRET);

    const request = new Request("http://localhost/admin/disputes", { headers: { cookie: cookieOf(response) } });
    expect(isAdminRequest(request)).toBe(true);
    expect(isAdminRequest(new Request("http://localhost/admin/disputes"))).toBe(false);
  });

  it("marks the cookie Secure in production", async () => {
    withSecret(SECRET);
    const env = process.env as Record<string, string | undefined>;
    const before = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      const header = (await signInRoute(signIn(SECRET))).headers.get("set-cookie") ?? "";
      expect(header).toContain("Secure");
    } finally {
      env.NODE_ENV = before;
    }
  });

  it("rejects tampered, expired and rotated tokens", () => {
    withSecret(SECRET);
    const now = Date.now();
    const token = createAdminToken(now)!;
    expect(readAdminToken(token, now)).toBe(true);
    expect(readAdminToken(token, now + 9 * 60 * 60 * 1000)).toBe(false);
    expect(readAdminToken(`${token}x`, now)).toBe(false);
    expect(readAdminToken(token.replace(/^\d/, "9"), now)).toBe(false);
    expect(readAdminToken(null)).toBe(false);
    withSecret("a different secret");
    expect(readAdminToken(token, now)).toBe(false);
  });

  it("throttles repeated wrong guesses and clears the cookie on sign out", async () => {
    withSecret(SECRET);
    for (let i = 0; i < 8; i += 1) await signInRoute(signIn("bad", "198.51.100.9"));
    expect((await signInRoute(signIn(SECRET, "198.51.100.9"))).status).toBe(429);
    expect((await signInRoute(signIn(SECRET, "198.51.100.10"))).status).toBe(200);
    const out = await signOutRoute();
    expect(out.status).toBe(200);
    expect(out.headers.get("set-cookie")).toContain("Max-Age=0");
  });
});

async function dispute(opts: { price: string; resolution?: "refund" | "release"; network?: "testnet" | "mainnet"; at: Date }) {
  const builder = account();
  const created = await makeCampaign(builder, opts.price);
  const spot = created.spots[0]!;
  const reserved = await reserveSpot(db, { spotId: spot.id, sponsorAddress: account() }, zeroProbe);
  const id = reserved.sponsorship.id;
  const contract = contractId();
  await db
    .update(sponsorships)
    .set({
      status: opts.resolution === "refund" ? "refunded" : "funded",
      escrowContractId: contract,
      disputedAt: opts.at,
      disputeReason: "Nothing was delivered",
      resolution: opts.resolution ?? null,
      resolvedAt: opts.resolution ? new Date(opts.at.getTime() + 60_000) : null,
      network: opts.network ?? "testnet",
    })
    .where(eq(sponsorships.id, id));
  await db.update(spots).set({ status: "funded" }).where(eq(spots.id, spot.id));
  if (opts.network) await db.update(campaigns).set({ network: opts.network }).where(eq(campaigns.id, created.campaign.id));
  const dispute = txHash();
  await db.insert(chainTransactions).values({
    sponsorshipId: id,
    operation: "dispute",
    hash: dispute,
    status: "verified",
    explorerUrl: `https://stellar.expert/explorer/testnet/tx/${dispute}`,
  });
  let resolve: string | null = null;
  if (opts.resolution) {
    resolve = txHash();
    await db.insert(chainTransactions).values({
      sponsorshipId: id,
      operation: "resolve",
      hash: resolve,
      status: "verified",
      explorerUrl: `https://stellar.expert/explorer/testnet/tx/${resolve}`,
    });
  }
  return { id, contract, dispute, resolve, builder, title: created.campaign.title };
}

describe("admin disputes query", () => {
  it("scopes disputes to the active network", async () => {
    const mine = await dispute({ price: "40", at: new Date("2031-01-01T00:00:00Z") });
    const other = await dispute({ price: "99", network: "mainnet", at: new Date("2031-01-02T00:00:00Z") });
    const testnet = await loadAdminDisputes(db, "testnet");
    const mainnet = await loadAdminDisputes(db, "mainnet");
    expect(testnet.open.map((item) => item.id)).toContain(mine.id);
    expect(testnet.open.map((item) => item.id)).not.toContain(other.id);
    expect(mainnet.open.map((item) => item.id)).toContain(other.id);
    expect(mainnet.open.map((item) => item.id)).not.toContain(mine.id);
  });

  it("orders open oldest first, resolved newest first, and totals only open amounts", async () => {
    const tag = new Date("2032-06-01T00:00:00Z");
    const older = await dispute({ price: "10.50", at: new Date(tag.getTime() + 1_000) });
    const newer = await dispute({ price: "20", at: new Date(tag.getTime() + 2_000) });
    const refunded = await dispute({ price: "300", resolution: "refund", at: new Date(tag.getTime() + 3_000) });
    const released = await dispute({ price: "400", resolution: "release", at: new Date(tag.getTime() + 4_000) });
    const data = await loadAdminDisputes(db, "testnet");

    const openIds = data.open.map((item) => item.id);
    expect(openIds.indexOf(older.id)).toBeLessThan(openIds.indexOf(newer.id));
    const resolvedIds = data.resolved.map((item) => item.id);
    expect(resolvedIds.indexOf(released.id)).toBeLessThan(resolvedIds.indexOf(refunded.id));
    expect(data.resolved.find((item) => item.id === refunded.id)).toMatchObject({ resolution: "refund", resolveTxHash: refunded.resolve });
    expect(data.resolved.find((item) => item.id === released.id)?.resolution).toBe("release");

    const open = data.open.find((item) => item.id === older.id)!;
    expect(open).toMatchObject({
      priceUsdc: "10.50",
      disputeReason: "Nothing was delivered",
      escrowContractId: older.contract,
      disputeTxHash: older.dispute,
      campaignTitle: older.title,
      creatorAddress: older.builder,
    });
    expect(open.escrowUrl).toContain(`/contract/${older.contract}`);
    expect(data.openCount).toBe(data.open.length);
    expect(data.resolvedCount).toBe(data.resolved.length);
    // Resolved amounts never count as "in dispute".
    const expected = data.open.reduce((sum, item) => sum + Math.round(Number(item.priceUsdc) * 100), 0);
    expect(Math.round(Number(data.inDisputeUsdc) * 100)).toBe(expected);
  });
});
