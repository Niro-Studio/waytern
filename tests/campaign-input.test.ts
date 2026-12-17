import { readFileSync } from "node:fs";
import path from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/campaigns/route";
import { parseCreateCampaign, createCampaign } from "@/lib/domain/campaigns";
import { createOwnershipChallenge, issueOwnershipChallenge, verifyOwnershipProof } from "@/lib/domain/ownership";
import { db } from "./helpers";

const root = path.resolve(__dirname, "..");

function validBody(address: string, patch: Record<string, unknown> = {}) {
  const proof = createOwnershipChallenge(address);
  return {
    builderName: "Test builder",
    builderAddress: address,
    eventName: "Cartago weekend",
    eventUrl: "https://example.com/waytern-test-event",
    location: "Cartago",
    purpose: "Automated test campaign. Not a real traveler and not a fundraising result.",
    budgetUsdc: "800",
    deadline: "2027-06-01T00:00:00.000Z",
    evidenceUrl: "https://example.com/waytern-test-acceptance",
    releaseCondition: "Release after the acceptance link is approved.",
    spots: [{
      name: "Flight",
      covers: "Round-trip flight",
      sponsorGets: "Your logo on the campaign page with a link to your site",
      priceUsdc: "100",
    }],
    ownership: {
      message: proof.message,
      token: proof.token,
      signature: "c2lnbmF0dXJl",
    },
    ...patch,
  };
}

describe("campaign input", () => {
  it("rejects invalid JSON with 400", async () => {
    const response = await POST(new Request("http://localhost/api/campaigns", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    }));
    expect(response.status).toBe(400);
    const body = await response.json() as { error: { message: string } };
    expect(body.error.message).toBe("Invalid JSON");
  });

  it("uses a friendly address message instead of a raw Zod string", () => {
    const address = Keypair.random().publicKey();
    expect(() => parseCreateCampaign({ ...validBody(address), builderAddress: "not-an-address" })).toThrow(
      /Enter a valid Stellar address \(starts with G, 56 characters\)/,
    );
  });

  it("caps the event name at 80 characters", () => {
    const address = Keypair.random().publicKey();
    expect(() => parseCreateCampaign({ ...validBody(address), eventName: "A".repeat(110) })).toThrow(
      /Event name must be 80 characters or fewer/,
    );
  });

  it("stores what a spot covers and what the sponsor gets", async () => {
    const address = Keypair.random().publicKey();
    const { input } = parseCreateCampaign(validBody(address));
    const created = await createCampaign(db, input, { network: "testnet" });
    expect(created.spots[0]).toMatchObject({
      covers: "Round-trip flight",
      sponsorGets: "Your logo on the campaign page with a link to your site",
    });
  });

  it("rejects the same bad amounts the form rejects, on the matching field", async () => {
    const address = Keypair.random().publicKey();
    const cases = [
      { budgetUsdc: "0", message: "Budget must be greater than 0 USDC.", field: "budgetUsdc" },
      { budgetUsdc: "-10", message: "Budget must be greater than 0 USDC.", field: "budgetUsdc" },
      { budgetUsdc: "abc", message: "Enter a budget in USDC.", field: "budgetUsdc" },
      { budgetUsdc: "1e3", message: "Enter a budget in USDC.", field: "budgetUsdc" },
      { budgetUsdc: "1.234", message: "Use at most 2 decimals.", field: "budgetUsdc" },
      { budgetUsdc: "50", message: "The trip budget must be at least the sum of the spot prices. The budget is the whole trip; the spots are the amount still missing.", field: "budgetUsdc" },
      { budgetUsdc: "1000000.01", message: "The trip budget in this MVP is capped at 1,000,000 USDC.", field: "budgetUsdc" },
    ];
    for (const item of cases) {
      const { input } = parseCreateCampaign(validBody(address, { budgetUsdc: item.budgetUsdc }));
      await expect(createCampaign(db, input, { network: "testnet" })).rejects.toMatchObject({
        message: item.message,
        field: item.field,
        status: 400,
      });
    }
    const price = validBody(address).spots as { priceUsdc: string }[];
    const tooFine = parseCreateCampaign(validBody(address, { spots: [{ ...price[0], priceUsdc: "1.234" }] }));
    await expect(createCampaign(db, tooFine.input, { network: "testnet" })).rejects.toMatchObject({
      message: "Use at most 2 decimals.",
      field: "spot-0-price",
    });
    const scientific = parseCreateCampaign(validBody(address, { spots: [{ ...price[0], priceUsdc: "1e3" }] }));
    await expect(createCampaign(db, scientific.input, { network: "testnet" })).rejects.toMatchObject({
      message: "Enter a spot price in USDC.",
      field: "spot-0-price",
    });
  });

  it("rejects a deadline in the past or more than a year ahead", async () => {
    const address = Keypair.random().publicKey();
    const past = parseCreateCampaign(validBody(address, { deadline: "2020-01-01T00:00:00.000Z" }));
    await expect(createCampaign(db, past.input, { network: "testnet", now: new Date("2026-06-01T00:00:00.000Z") })).rejects.toMatchObject({
      message: "The deadline must be in the future.",
      field: "deadline",
      status: 400,
    });
    const distant = parseCreateCampaign(validBody(address, { deadline: "2028-01-01T00:00:00.000Z" }));
    await expect(createCampaign(db, distant.input, { network: "testnet", now: new Date("2026-06-01T00:00:00.000Z") })).rejects.toMatchObject({
      message: "The deadline must be within 1 year.",
      field: "deadline",
      status: 400,
    });
  });

  it("says the budget must be greater than 0 USDC", async () => {
    const address = Keypair.random().publicKey();
    const { input } = parseCreateCampaign(validBody(address, { budgetUsdc: "0" }));
    await expect(createCampaign(db, input, { network: "testnet" })).rejects.toMatchObject({
      message: "Budget must be greater than 0 USDC.",
      status: 400,
    });
  });

  it("accepts a signature from the builder and rejects another key", async () => {
    const builder = Keypair.random();
    const challenge = await issueOwnershipChallenge(db, builder.publicKey());
    const proof = {
      message: challenge.message,
      token: challenge.token,
      signature: Buffer.from(builder.signMessage(challenge.message)).toString("base64"),
    };
    const other = Keypair.random();
    const forged = { ...proof, signature: Buffer.from(other.signMessage(challenge.message)).toString("base64") };
    await expect(verifyOwnershipProof(db, builder.publicKey(), forged)).rejects.toMatchObject({
      code: "OWNERSHIP_INVALID",
      status: 400,
    });
    await expect(verifyOwnershipProof(db, builder.publicKey(), proof)).resolves.toBeUndefined();
  });

  it("rejects a reused publish signature with 400", async () => {
    const builder = Keypair.random();
    const challenge = await issueOwnershipChallenge(db, builder.publicKey());
    const signature = Buffer.from(builder.signMessage(challenge.message)).toString("base64");
    const suffix = builder.publicKey().slice(0, 8);
    const publish = (eventName: string) =>
      POST(new Request("http://localhost/api/campaigns", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validBody(builder.publicKey(), {
          eventName,
          ownership: { message: challenge.message, token: challenge.token, signature },
        })),
      }));

    const first = await publish(`Replay one ${suffix}`);
    expect(first.status).toBe(201);
    const second = await publish(`Replay two ${suffix}`);
    expect(second.status).toBe(400);
    const body = await second.json() as { error: { code: string; message: string } };
    expect(body.error.code).toBe("OWNERSHIP_REPLAY");
    expect(body.error.message).toBe("This ownership proof was already used.");
  });

  it("lists the Freighter module as Varial, with MetaMask after it, and does not load the kit's alias", () => {
    const wallet = readFileSync(path.join(root, "components/wallet.ts"), "utf8");
    const moduleSource = readFileSync(path.join(root, "components/freighter-module.ts"), "utf8");
    expect(wallet).not.toContain("modules/freighter");
    expect(wallet).toContain("modules/metamask");
    expect(wallet.indexOf("new MetaMaskModule()")).toBeGreaterThan(wallet.indexOf("new WayternFreighterModule()"));
    expect(wallet.indexOf("new MetaMaskModule()")).toBeLessThan(wallet.indexOf("new xBullModule()"));
    expect(wallet).toContain("modules/xbull");
    expect(wallet).toContain("modules/albedo");
    expect(wallet).toContain("modules/lobstr");
    expect(moduleSource).toContain('productName = "Varial"');
    expect(moduleSource).toContain('WAYTERN_FREIGHTER_ID = "freighter"');
    expect(moduleSource).toContain("https://www.freighter.app/");
    expect(moduleSource).not.toContain("varialwallet.com");
    expect(moduleSource).toContain("@stellar/freighter-api");
  });
});
