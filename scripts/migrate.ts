import { config as loadEnv } from "dotenv";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDatabase } from "@/lib/db/client";

loadEnv();

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env.");
  process.exit(1);
}

const { db, sql } = createDatabase(url, 1);
await migrate(db, { migrationsFolder: "./drizzle" });
await sql.end();
console.log("Migrations applied.");
