// Vercel build: on Preview deployments only, apply the additive drizzle migrations first.
// Failure is logged and does not block the build. Production is never migrated here.
import { spawnSync } from "node:child_process";

const run = (args) => spawnSync("pnpm", args, { stdio: "inherit" });

if (process.env.VERCEL_ENV === "preview" && process.env.DATABASE_URL) {
  console.log("[vercel-build] Preview: applying migrations");
  const migrated = run(["db:migrate"]);
  if (migrated.status !== 0) console.warn("[vercel-build] Migration failed; continuing with the build.");
} else {
  console.log("[vercel-build] Skipping migrations (not a Preview deployment or no DATABASE_URL).");
}

process.exit(run(["build"]).status ?? 1);
