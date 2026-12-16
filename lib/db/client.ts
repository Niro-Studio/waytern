import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { AppError } from "@/lib/errors";
import * as schema from "@/lib/db/schema";

export type Database = PostgresJsDatabase<typeof schema>;

export function createDatabase(url: string, max = 10): { db: Database; sql: postgres.Sql } {
  const sql = postgres(url, { max, prepare: false, onnotice: () => undefined });
  const db = drizzle(sql, { schema });
  return { db, sql };
}

let cached: { db: Database; sql: postgres.Sql } | undefined;

export function getDb(): Database {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new AppError(
      "DATABASE_URL_MISSING",
      "Set DATABASE_URL to a Postgres connection string. See .env.example.",
      500,
    );
  }
  if (!cached) cached = createDatabase(url);
  return cached.db;
}
