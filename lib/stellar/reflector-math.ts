export const REFLECTOR_NETWORK = "testnet" as const;
/** Reflector external CEX and DEX oracle on Testnet (SEP-40). Prices are quoted in USD. */
export const REFLECTOR_CEX_CONTRACT = "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63";
/** Reflector fiat FX oracle on Testnet (SEP-40). Prices are quoted in USD. */
export const REFLECTOR_FX_CONTRACT = "CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W";
export const REFLECTOR_DECIMALS = 14;

export const FX_CURRENCIES = ["EUR", "BRL", "MXN", "GBP", "CAD"] as const;
export type FxCurrency = (typeof FX_CURRENCIES)[number];
export type BudgetCurrency = "USDC" | FxCurrency;
export const BUDGET_CURRENCIES: readonly BudgetCurrency[] = ["USDC", ...FX_CURRENCIES];

export type OraclePrices = {
  available: boolean;
  xlmUsd: number | null;
  eurUsd: number | null;
  updatedAt: string | null;
  contractId: string;
  /** Reflector fiat FX contract. */
  fxContractId: string;
  /** USD per one unit of each currency. A currency that did not answer is omitted. */
  fxRates: Partial<Record<FxCurrency, number>>;
  network: typeof REFLECTOR_NETWORK;
};

/** Reflector returns an i128 scaled by 10^14. Converts it to a plain number without going through float division of huge ints. */
export function priceFromI128(raw: bigint, decimals = REFLECTOR_DECIMALS): number | null {
  if (raw <= 0n) return null;
  const scale = 10n ** BigInt(decimals);
  const whole = raw / scale;
  const fraction = raw % scale;
  const value = Number(whole) + Number(fraction) / Number(scale);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** USDC is treated as 1 USD. Returns null when there is no usable XLM price. */
export function usdToXlm(usd: number, xlmUsd: number | null): number | null {
  if (!xlmUsd || xlmUsd <= 0 || !Number.isFinite(usd) || usd < 0) return null;
  return usd / xlmUsd;
}


/**
 * Local fiat to USDC (USDC is treated as 1 USD), rounded to 2 decimals.
 * Returns null when the amount is not a usable number or the oracle has no rate for that currency.
 */
export function fiatToUsdc(amount: number, currency: BudgetCurrency, prices: OraclePrices): number | null {
  if (!Number.isFinite(amount) || amount < 0) return null;
  let rate: number | undefined;
  if (currency === "USDC") rate = 1;
  else {
    if (!prices.available) return null;
    rate = prices.fxRates[currency];
  }
  if (!rate || !Number.isFinite(rate) || rate <= 0) return null;
  return Math.round(amount * rate * 100) / 100;
}
