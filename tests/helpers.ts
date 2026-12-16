import { Account, Address, BASE_FEE, Contract, Keypair, StrKey, TransactionBuilder } from "@stellar/stellar-sdk";
import { eq } from "drizzle-orm";
import { networkPreset } from "@/lib/config";
import { createDatabase, type Database } from "@/lib/db/client";
import { sponsorships } from "@/lib/db/schema";
import { createCampaign } from "@/lib/domain/campaigns";
import { AppError, isAppError } from "@/lib/errors";
import { parseTransaction, transactionHashHex } from "@/lib/stellar/xdr";

const connection = createDatabase(
  process.env.DATABASE_URL ?? "postgres://waytern:waytern@127.0.0.1:5432/waytern_test",
  5,
);

export const db: Database = connection.db;

export const zeroProbe = {
  escrowUsdcBalance: async (): Promise<bigint> => 0n,
};

export function account(): string {
  return Keypair.random().publicKey();
}

export function contractId(): string {
  return StrKey.encodeContract(Buffer.from(Keypair.random().rawPublicKey()));
}

export function txHash(): string {
  return Buffer.from(Keypair.random().rawPublicKey()).toString("hex");
}

export async function errorCode(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (isAppError(error)) return error.code;
    throw error;
  }
  throw new Error("Expected an AppError.");
}

export function syncErrorCode(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (isAppError(error)) return error.code;
    throw error;
  }
  throw new Error("Expected an AppError.");
}

export async function makeCampaign(builderAddress: string, price = "100") {
  return createCampaign(
    db,
    {
      builderName: "Test builder",
      builderAddress,
      eventName: `Test event ${Keypair.random().publicKey().slice(0, 6)}`,
      eventUrl: "https://example.com/waytern-test-event",
      location: "Cartago",
      purpose: "Automated test campaign. Not a real traveler and not a fundraising result.",
      budgetUsdc: "800",
      deadline: "2027-06-01T00:00:00.000Z",
      evidenceUrl: "https://example.com/waytern-test-acceptance",
      releaseCondition: "Release after the acceptance link is approved.",
      spots: [
        { name: "Flight", covers: "Round-trip flight", sponsorGets: "Logo on the page", priceUsdc: price },
        { name: "Lodging", covers: "4 nights near the venue", sponsorGets: "Thank-you mention", priceUsdc: price },
      ],
    },
    { network: "testnet" },
  );
}

export function signedInvoke(signer: Keypair): { xdr: string; hash: string } {
  const network = networkPreset("testnet");
  const tx = new TransactionBuilder(new Account(signer.publicKey(), "1"), {
    fee: BASE_FEE,
    networkPassphrase: network.passphrase,
  })
    .addOperation(new Contract(network.usdcContractId).call("balance", new Address(Keypair.random().publicKey()).toScVal()))
    .setTimeout(30)
    .build();
  tx.sign(signer);
  const xdr = tx.toXDR();
  return { xdr, hash: transactionHashHex(parseTransaction(xdr, network.passphrase)) };
}

export async function markPrepared(sponsorshipId: string, action: string, hash: string, escrow?: string) {
  await db
    .update(sponsorships)
    .set({
      preparedAction: action,
      preparedHash: hash,
      escrowContractId: escrow,
      updatedAt: new Date(),
    })
    .where(eq(sponsorships.id, sponsorshipId));
}

export function expectApp(error: unknown): asserts error is AppError {
  if (!isAppError(error)) throw error;
}
