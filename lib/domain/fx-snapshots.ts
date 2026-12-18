import { eq } from "drizzle-orm";
import { campaignFxSnapshots, type CampaignFxSnapshot } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { BUDGET_CURRENCIES, type BudgetCurrency, type FxCurrency, type OraclePrices } from "@/lib/stellar/reflector-math";

export { BUDGET_CURRENCIES };
export type { BudgetCurrency };

/** Postgres undefined_table (42P01), also when the driver error is wrapped as a cause. */
export function isMissingTableError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    const { code, message, cause } = current as { code?: unknown; message?: unknown; cause?: unknown };
    if (code === "42P01") return true;
    if (typeof message === "string" && /campaign_fx_snapshots.*does not exist|relation "campaign_fx_snapshots"/i.test(message)) return true;
    current = cause;
  }
  return false;
}

/**
 * Stores the oracle rate that was live when a campaign was created in local currency.
 * The rate always comes from the server's own oracle read, never from the client.
 * Never throws: if the table is missing (migration not run) or the oracle is down, creation still succeeds.
 */
export async function recordCampaignFxSnapshot(
  db: Database,
  campaignId: string,
  currency: BudgetCurrency | undefined,
  readPrices: () => Promise<OraclePrices>,
): Promise<boolean> {
  if (!currency || currency === "USDC") return false;
  try {
    const prices = await readPrices();
    const feed = prices.available ? prices.feeds[currency as FxCurrency] : undefined;
    const rate = feed?.price ?? prices.fxRates[currency as FxCurrency];
    if (!prices.available || !rate || rate <= 0) return false;
    await db.insert(campaignFxSnapshots).values({
      campaignId,
      currency,
      rate: rate.toFixed(14),
      twap: feed ? feed.twap.toFixed(14) : null,
      oracleTimestamp: feed?.timestamp ?? (Math.floor(Date.parse(prices.updatedAt ?? "") / 1000) || 0),
      contractId: prices.fxContractId,
      network: prices.network,
    });
    return true;
  } catch {
    return false;
  }
}

/** The stored FX snapshot of a campaign, or null when there is none or the table does not exist yet. */
export async function getCampaignFxSnapshot(db: Database, campaignId: string): Promise<CampaignFxSnapshot | null> {
  try {
    const [row] = await db.select().from(campaignFxSnapshots).where(eq(campaignFxSnapshots.campaignId, campaignId)).limit(1);
    return row ?? null;
  } catch (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
}
