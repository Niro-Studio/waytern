import type { BudgetCurrency, FeedMeta, FxCurrency, OraclePrices } from "@/lib/stellar/reflector-math";

/** What the spot price switcher offers: USDC itself, the five fiat currencies, and XLM. */
export type DisplayCurrency = BudgetCurrency | "XLM";
export const DISPLAY_CURRENCIES: readonly DisplayCurrency[] = ["USDC", "EUR", "BRL", "MXN", "GBP", "CAD", "XLM"];

export function isDisplayCurrency(value: unknown): value is DisplayCurrency {
  return typeof value === "string" && (DISPLAY_CURRENCIES as readonly string[]).includes(value);
}

/** USDC is treated as 1 USD. Returns null when the oracle has no usable rate for the currency. */
export function convertUsdc(usdc: number, currency: DisplayCurrency, prices: OraclePrices | null): number | null {
  if (!Number.isFinite(usdc) || usdc < 0) return null;
  if (currency === "USDC") return usdc;
  if (!prices?.available) return null;
  const usdPerUnit = currency === "XLM" ? prices.xlmUsd : prices.fxRates[currency as FxCurrency];
  if (!usdPerUnit || usdPerUnit <= 0) return null;
  return usdc / usdPerUnit;
}

/** Plain-text amount: "€92.50", "R$ 540", "2,140 XLM", "$100 USDC". */
export function formatDisplay(value: number, currency: DisplayCurrency, locale: string): string {
  if (currency === "USDC") return `$${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value)} USDC`;
  if (currency === "XLM") return `${new Intl.NumberFormat(locale, { maximumFractionDigits: value >= 100 ? 0 : 2 }).format(value)} XLM`;
  return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
}

/** The feed that backs a currency: XLM for USDC and XLM views (USDC has no feed of its own), the fiat feed otherwise. */
export function feedFor(currency: DisplayCurrency, prices: OraclePrices | null): FeedMeta | null {
  if (!prices?.available) return null;
  if (currency === "USDC" || currency === "XLM") return prices.feeds.XLM ?? null;
  return prices.feeds[currency as FxCurrency] ?? null;
}

/** Whole minutes since the oracle timestamp, never negative. */
export function minutesSince(timestampSeconds: number, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs / 1000 - timestampSeconds) / 60));
}
