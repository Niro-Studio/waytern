import { Keypair } from "@stellar/stellar-sdk";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDatabase } from "@/lib/db/client";

process.env.STELLAR_NETWORK = "testnet";
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://waytern:waytern@127.0.0.1:5432/waytern_test";
process.env.PLATFORM_ADDRESS ??= Keypair.random().publicKey();
process.env.RESERVATION_TTL_SECONDS = "900";
process.env.PLATFORM_FEE_PERCENT = "0";
process.env.TRUSTLESS_MILESTONE_INDEX = "0";
delete process.env.DISPUTE_RESOLVER_ADDRESS;
delete process.env.TRUSTLESS_WORK_API_KEY;
delete process.env.TRUSTLESS_WORK_API_URL;
delete process.env.STELLAR_NETWORK_PASSPHRASE;
delete process.env.STELLAR_RPC_URL;
delete process.env.STELLAR_HORIZON_URL;
delete process.env.STELLAR_EXPLORER_URL;
delete process.env.STELLAR_FRIENDBOT_URL;
delete process.env.STELLAR_USDC_CODE;
delete process.env.STELLAR_USDC_ISSUER;
delete process.env.STELLAR_USDC_CONTRACT_ID;

const { db, sql } = createDatabase(process.env.DATABASE_URL, 1);
await migrate(db, { migrationsFolder: "./drizzle" });
await sql.end();
