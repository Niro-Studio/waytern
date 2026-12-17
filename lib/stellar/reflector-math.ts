export const REFLECTOR_NETWORK = "testnet" as const;
/** Reflector external CEX and DEX oracle on Testnet (SEP-40). Prices are quoted in USD. */
export const REFLECTOR_CEX_CONTRACT = "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63";
export const REFLECTOR_DECIMALS = 14;

export type OraclePrices = {
  available: boolean;
  xlmUsd: number | null;
  eurUsd: number | null;
  updatedAt: string | null;
  contractId: string;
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

