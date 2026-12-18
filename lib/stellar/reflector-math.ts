export type ReflectorNetwork = "testnet" | "mainnet";

/** Reflector oracle contracts per network (SEP-40). Prices are quoted in USD. */
export const REFLECTOR_CONTRACTS: Record<ReflectorNetwork, { cex: string; fx: string }> = {
  testnet: {
    cex: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63",
    fx: "CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W",
  },
  mainnet: {
    cex: "CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN",
    fx: "CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC",
  },
};

/** Picks the oracle contracts for a network. `STELLAR_NETWORK` decides which one the server uses. */
export function reflectorContracts(network: ReflectorNetwork): { cex: string; fx: string } {
  return REFLECTOR_CONTRACTS[network === "mainnet" ? "mainnet" : "testnet"];
}

export const REFLECTOR_NETWORK = "testnet" as const;
/** Testnet CEX oracle. Kept for callers that still link to the Testnet contract. Use `reflectorContracts` for the active network. */
export const REFLECTOR_CEX_CONTRACT = REFLECTOR_CONTRACTS.testnet.cex;
/** Testnet FX oracle. Kept for callers that still link to the Testnet contract. Use `reflectorContracts` for the active network. */
export const REFLECTOR_FX_CONTRACT = REFLECTOR_CONTRACTS.testnet.fx;
export const REFLECTOR_DECIMALS = 14;
/** A feed older than this many seconds is flagged stale. */
export const STALE_AFTER_SECONDS = 900;
/** Deviation of the last price from the TWAP above which a feed is flagged volatile (2%). */
export const VOLATILE_DEVIATION_BPS = 200;

export const FX_CURRENCIES = ["EUR", "BRL", "MXN", "GBP", "CAD"] as const;
export type FxCurrency = (typeof FX_CURRENCIES)[number];
export type BudgetCurrency = "USDC" | FxCurrency;
export const BUDGET_CURRENCIES: readonly BudgetCurrency[] = ["USDC", ...FX_CURRENCIES];

/** Per-feed audit data: last price, TWAP over the sampled window, and freshness flags. */
export type FeedMeta = {
  price: number;
  twap: number;
  deviationBps: number;
  volatile: boolean;
  /** Unix seconds of the latest sample. */
  timestamp: number;
  stale: boolean;
};

export type OraclePrices = {
  available: boolean;
  xlmUsd: number | null;
  eurUsd: number | null;
  updatedAt: string | null;
  contractId: string;
  /** Reflector CEX contract. Same value as `contractId`. */
  cexContractId: string;
  /** Reflector fiat FX contract. */
  fxContractId: string;
  cexExplorerUrl: string;
  fxExplorerUrl: string;
  /** Metadata per feed ("XLM" plus each fiat symbol). A feed that did not answer is omitted. */
  feeds: Partial<Record<"XLM" | FxCurrency, FeedMeta>>;
  /** USD per one unit of each currency. A currency that did not answer is omitted. */
  fxRates: Partial<Record<FxCurrency, number>>;
  network: ReflectorNetwork;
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


export type TwapSample = { price: bigint; timestamp: bigint };
export type TwapStats = {
  lastPrice: number | null;
  twap: number | null;
  deviationBps: number;
  volatile: boolean;
  latestTimestamp: number | null;
  sampleCount: number;
};

/**
 * Average of the raw bigint prices (a simple TWAP over equally spaced samples) against the latest one.
 * Flags `volatile` when |last - twap| / twap is above 2%. With fewer than 2 usable samples the twap is the
 * last price, so the deviation is 0 and nothing is flagged. With none, every value is null or 0.
 */
export function computeTwapStats(samples: TwapSample[], decimals = REFLECTOR_DECIMALS): TwapStats {
  const usable = samples.filter((sample) => sample.price > 0n);
  if (usable.length === 0) {
    return { lastPrice: null, twap: null, deviationBps: 0, volatile: false, latestTimestamp: null, sampleCount: 0 };
  }
  const latest = usable.reduce((best, sample) => (sample.timestamp > best.timestamp ? sample : best));
  const sum = usable.reduce((total, sample) => total + sample.price, 0n);
  const average = usable.length < 2 ? latest.price : sum / BigInt(usable.length);
  const diff = latest.price > average ? latest.price - average : average - latest.price;
  const deviationBps = Number((diff * 10_000n) / average);
  return {
    lastPrice: priceFromI128(latest.price, decimals),
    twap: priceFromI128(average, decimals),
    deviationBps,
    volatile: usable.length >= 2 && diff * 100n > average * 2n,
    latestTimestamp: Number(latest.timestamp),
    sampleCount: usable.length,
  };
}

/** True when the latest sample is more than 15 minutes older than `nowSeconds`. */
export function isStale(timestampSeconds: number, nowSeconds: number): boolean {
  return nowSeconds - timestampSeconds > STALE_AFTER_SECONDS;
}
