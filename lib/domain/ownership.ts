import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getNetwork, getNetworkName } from "@/lib/config";
import type { Database } from "@/lib/db/client";
import { ownershipNonces } from "@/lib/db/schema";
import type { OwnershipProof } from "@/lib/domain/campaigns";
import { AppError } from "@/lib/errors";
import { verifySep53Message } from "@/lib/stellar/message";

const TTL_MS = 10 * 60 * 1000;

export const MIN_MAINNET_SECRET_LENGTH = 32;

/**
 * Signs ownership challenges and wallet sessions. On Mainnet a strong dedicated secret is mandatory:
 * there is no fallback to the database URL or a fixed local value, which anyone could guess or read.
 */
export function secret(): string {
  const configured = process.env.OWNERSHIP_CHALLENGE_SECRET?.trim();
  if (getNetworkName() === "mainnet") {
    if (!configured || configured.length < MIN_MAINNET_SECRET_LENGTH) {
      throw new AppError(
        "OWNERSHIP_SECRET_WEAK",
        `OWNERSHIP_CHALLENGE_SECRET must be set to at least ${MIN_MAINNET_SECRET_LENGTH} characters when STELLAR_NETWORK is mainnet.`,
        500,
      );
    }
    return configured;
  }
  if (configured) return configured;
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) return `waytern-ownership:${databaseUrl}`;
  return "waytern-ownership-local";
}

function signToken(address: string, nonce: string, expiresAt: string): string {
  return createHmac("sha256", secret()).update(`${address}.${nonce}.${expiresAt}`).digest("base64url");
}

export function ownershipMessage(address: string, nonce: string, expiresAt: string): string {
  return [
    "Waytern campaign ownership",
    `Network: ${getNetwork().name}`,
    `Address: ${address}`,
    `Nonce: ${nonce}`,
    `Expires: ${expiresAt}`,
  ].join("\n");
}

export function createOwnershipChallenge(address: string, now = new Date()) {
  const nonce = randomBytes(16).toString("hex");
  const expiresAt = new Date(now.getTime() + TTL_MS).toISOString();
  return {
    nonce,
    message: ownershipMessage(address, nonce, expiresAt),
    token: signToken(address, nonce, expiresAt),
    expiresAt,
  };
}

export async function issueOwnershipChallenge(db: Database, address: string, now = new Date()) {
  const challenge = createOwnershipChallenge(address, now);
  await db.insert(ownershipNonces).values({
    nonce: challenge.nonce,
    address,
    expiresAt: new Date(challenge.expiresAt),
  });
  return {
    message: challenge.message,
    token: challenge.token,
    expiresAt: challenge.expiresAt,
  };
}

export async function verifyOwnershipProof(
  db: Database,
  address: string,
  proof: OwnershipProof,
  now = new Date(),
): Promise<void> {
  const nonce = proof.message.split("\n").find((line) => line.startsWith("Nonce: "))?.slice("Nonce: ".length) ?? "";
  const expiresAt = proof.message.split("\n").find((line) => line.startsWith("Expires: "))?.slice("Expires: ".length) ?? "";
  const expires = Date.parse(expiresAt);
  const expectedMessage = ownershipMessage(address, nonce, expiresAt);
  const expectedToken = Buffer.from(signToken(address, nonce, expiresAt));
  const presented = Buffer.from(proof.token);
  const tokenMatches = presented.length === expectedToken.length && timingSafeEqual(presented, expectedToken);
  if (!/^[0-9a-f]{32}$/.test(nonce) || proof.message !== expectedMessage || !tokenMatches) {
    throw new AppError("OWNERSHIP_INVALID", "Sign with the wallet that owns this Stellar address.", 400);
  }
  if (!Number.isFinite(expires) || expires <= now.getTime() || expires > now.getTime() + TTL_MS + 60_000) {
    throw new AppError("OWNERSHIP_EXPIRED", "This ownership proof has expired. Connect your wallet and try again.", 400);
  }
  let signed = false;
  try {
    signed = verifySep53Message(address, proof.message, proof.signature);
  } catch {
    signed = false;
  }
  if (!signed) {
    throw new AppError("OWNERSHIP_INVALID", "Sign with the wallet that owns this Stellar address.", 400);
  }
  const consumed = await db
    .update(ownershipNonces)
    .set({ usedAt: sql`now()` })
    .where(
      and(
        eq(ownershipNonces.nonce, nonce),
        eq(ownershipNonces.address, address),
        isNull(ownershipNonces.usedAt),
        sql`${ownershipNonces.expiresAt} > now()`,
      ),
    )
    .returning({ nonce: ownershipNonces.nonce });
  if (consumed.length === 0) {
    throw new AppError("OWNERSHIP_REPLAY", "This ownership proof was already used.", 400);
  }
}
