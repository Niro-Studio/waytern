import { cachedOraclePrices } from "@/lib/stellar/reflector";

export const dynamic = "force-dynamic";

/** Live XLM/USD and EUR/USD from Reflector on Soroban Testnet. Falls back to available: false and never errors. */
export async function GET() {
  const prices = await cachedOraclePrices();
  return Response.json(prices, {
    headers: { "Cache-Control": prices.available ? "public, s-maxage=300, stale-while-revalidate=60" : "no-store" },
  });
}
