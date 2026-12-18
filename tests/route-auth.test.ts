import { Keypair } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as fundRoute } from "@/app/api/campaigns/[slug]/fund/route";
import { POST as cancelRoute } from "@/app/api/sponsorships/[id]/cancel/route";
import { POST as prepareRoute } from "@/app/api/sponsorships/[id]/prepare/route";
import { POST as reserveRoute } from "@/app/api/spots/[spotId]/reserve/route";
import { createSessionToken, SESSION_COOKIE } from "@/lib/domain/session";
import { account, makeCampaign } from "@/tests/helpers";

const UUID = "00000000-0000-4000-8000-000000000000";

function call(path: string, body: unknown, as?: string): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (as) headers.cookie = `${SESSION_COOKIE}=${createSessionToken(as)}`;
  return new Request(`http://localhost${path}`, { method: "POST", headers, body: JSON.stringify(body) });
}

async function status(response: Response): Promise<{ status: number; code?: string }> {
  const payload = (await response.json().catch(() => ({}))) as { error?: { code?: string } };
  return { status: response.status, code: payload.error?.code };
}

describe("wallet session on sponsor and escrow routes", () => {
  const previousKey = process.env.TRUSTLESS_WORK_API_KEY;
  beforeEach(() => {
    process.env.TRUSTLESS_WORK_API_KEY = "test-key";
  });
  afterEach(() => {
    if (previousKey === undefined) delete process.env.TRUSTLESS_WORK_API_KEY;
    else process.env.TRUSTLESS_WORK_API_KEY = previousKey;
  });

  const sponsor = Keypair.random().publicKey();
  const other = Keypair.random().publicKey();

  describe("reserve", () => {
    it("returns 401 without a session and 403 for another wallet", async () => {
      const created = await makeCampaign(account());
      const spot = created.spots[0]!;
      const ctx = { params: Promise.resolve({ spotId: spot.id }) };
      expect(await status(await reserveRoute(call("/x", { sponsorAddress: sponsor }), ctx))).toEqual({ status: 401, code: "UNAUTHENTICATED" });
      expect(await status(await reserveRoute(call("/x", { sponsorAddress: sponsor }, other), ctx))).toEqual({ status: 403, code: "SESSION_MISMATCH" });
    });

    it("reserves the spot for the signed-in wallet", async () => {
      const created = await makeCampaign(account());
      const spot = created.spots[0]!;
      const response = await reserveRoute(call("/x", { sponsorAddress: sponsor }, sponsor), { params: Promise.resolve({ spotId: spot.id }) });
      expect(response.status).toBe(200);
      expect(((await response.json()) as { status: string }).status).toBe("pending");
    });
  });

  describe("fund the whole campaign", () => {
    it("returns 401 without a session and 403 for another wallet", async () => {
      const created = await makeCampaign(account());
      const ctx = { params: Promise.resolve({ slug: created.campaign.slug }) };
      expect(await status(await fundRoute(call("/x", { sponsorAddress: sponsor }), ctx))).toEqual({ status: 401, code: "UNAUTHENTICATED" });
      expect(await status(await fundRoute(call("/x", { sponsorAddress: sponsor }, other), ctx))).toEqual({ status: 403, code: "SESSION_MISMATCH" });
    });

    it("reserves every milestone for the signed-in wallet", async () => {
      const created = await makeCampaign(account());
      const response = await fundRoute(call("/x", { sponsorAddress: sponsor }, sponsor), { params: Promise.resolve({ slug: created.campaign.slug }) });
      expect(response.status).toBe(200);
      expect(((await response.json()) as { milestones: number }).milestones).toBe(2);
    });
  });

  describe("cancel a signature", () => {
    it("returns 401 without a session and 403 for another wallet", async () => {
      const ctx = { params: Promise.resolve({ id: UUID }) };
      expect(await status(await cancelRoute(call("/x", { signer: sponsor, step: "deploy" }), ctx))).toEqual({ status: 401, code: "UNAUTHENTICATED" });
      expect(await status(await cancelRoute(call("/x", { signer: sponsor, step: "deploy" }, other), ctx))).toEqual({ status: 403, code: "SESSION_MISMATCH" });
    });

    it("lets the signed-in sponsor release their own reservation and refuses a stranger who is signed in", async () => {
      const created = await makeCampaign(account());
      const reserved = await reserveRoute(call("/x", { sponsorAddress: sponsor }, sponsor), { params: Promise.resolve({ spotId: created.spots[0]!.id }) });
      const { sponsorshipId } = (await reserved.json()) as { sponsorshipId: string };
      const ctx = { params: Promise.resolve({ id: sponsorshipId }) };
      expect(await status(await cancelRoute(call("/x", { signer: other, step: "deploy" }, other), ctx))).toEqual({ status: 403, code: "WRONG_ROLE" });
      const ok = await cancelRoute(call("/x", { signer: sponsor, step: "deploy" }, sponsor), ctx);
      expect(ok.status).toBe(200);
      expect(((await ok.json()) as { releasedReservation: boolean }).releasedReservation).toBe(true);
    });
  });

  describe("prepare a transaction", () => {
    const body = (signer: string) => ({ signer, action: "deploy" });

    it("returns 401 without a session and 403 for another wallet", async () => {
      const ctx = { params: Promise.resolve({ id: UUID }) };
      expect(await status(await prepareRoute(call("/x", body(sponsor)), ctx))).toEqual({ status: 401, code: "UNAUTHENTICATED" });
      expect(await status(await prepareRoute(call("/x", body(sponsor), other), ctx))).toEqual({ status: 403, code: "SESSION_MISMATCH" });
    });

    it("lets a matching session through to the sponsorship lookup", async () => {
      const result = await status(await prepareRoute(call("/x", body(sponsor), sponsor), { params: Promise.resolve({ id: UUID }) }));
      expect(result.status).toBe(404);
      expect(result.code).toBe("NOT_FOUND");
    });
  });
});
