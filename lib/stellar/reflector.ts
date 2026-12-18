import {
  FX_CURRENCIES,
  computeTwapStats,
  isStale,
  priceFromI128,
  reflectorContracts,
  type FeedMeta,
  type FxCurrency,
  type OraclePrices,
  type TwapSample,
} from "@/lib/stellar/reflector-math";
import { getNetwork, type NetworkConfig } from "@/lib/config";
import { Account, BASE_FEE, Contract, rpc, scValToNative, TransactionBuilder, xdr } from "@stellar/stellar-sdk";

export const REFLECTOR_TTL_MS = 5 * 60 * 1000;
const READ_TIMEOUT_MS = 6000;
const ZERO_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
/** SEP-40 `prices` record count argument: about one hour of 5 minute rounds. */
const PRICES_RECORDS = 11;

function explorerContractUrl(network: NetworkConfig, contractId: string): string {
  return `${network.explorerUrl}/contract/${contractId}`;
}

export function unavailablePrices(network: NetworkConfig = getNetwork()): OraclePrices {
  const contracts = reflectorContracts(network.name);
  return {
    available: false,
    xlmUsd: null,
    eurUsd: null,
    updatedAt: null,
    contractId: contracts.cex,
    cexContractId: contracts.cex,
    fxContractId: contracts.fx,
    cexExplorerUrl: explorerContractUrl(network, contracts.cex),
    fxExplorerUrl: explorerContractUrl(network, contracts.fx),
    feeds: {},
    fxRates: {},
    network: network.name,
  };
}

type PriceData = { price: bigint; timestamp: bigint } | null;
/** A reader returns the newest sample, or the recent samples (newest first or not), or null. */
export type FeedReader = (contractId: string, symbol: string) => Promise<PriceData | TwapSample[]>;

/** Parses the Option<PriceData> that lastprice returns. None comes back as undefined or null. */
export function parsePriceData(value: unknown): PriceData {
  if (!value || typeof value !== "object") return null;
  const { price, timestamp } = value as { price?: unknown; timestamp?: unknown };
  if (typeof price !== "bigint" || typeof timestamp !== "bigint") return null;
  return { price, timestamp };
}

/** Parses the Option<Vec<PriceData>> that prices returns. Entries that are not PriceData are dropped. */
export function parsePriceList(value: unknown): TwapSample[] {
  if (!Array.isArray(value)) return [];
  return value.map(parsePriceData).filter((item): item is TwapSample => item !== null);
}

function assetOther(symbol: string): xdr.ScVal {
  return xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(symbol)]);
}

async function simulate(contractId: string, method: string, args: xdr.ScVal[], server: rpc.Server, network: NetworkConfig): Promise<unknown> {
  const tx = new TransactionBuilder(new Account(ZERO_ACCOUNT, "0"), { fee: BASE_FEE, networkPassphrase: network.passphrase })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  const simulation = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(simulation) || !simulation.result?.retval) return null;
  return scValToNative(simulation.result.retval);
}

export async function readLastPrice(
  contractId: string,
  symbol: string,
  network: NetworkConfig = getNetwork(),
  server: rpc.Server = new rpc.Server(network.rpcUrl),
): Promise<PriceData> {
  return parsePriceData(await simulate(contractId, "lastprice", [assetOther(symbol)], server, network));
}

/** SEP-40 `prices(asset, records)`. Falls back to `lastprice` when `prices` fails or returns nothing. */
export async function readPrices(
  contractId: string,
  symbol: string,
  network: NetworkConfig = getNetwork(),
  server: rpc.Server = new rpc.Server(network.rpcUrl),
): Promise<PriceData | TwapSample[]> {
  try {
    const samples = parsePriceList(await simulate(contractId, "prices", [assetOther(symbol), xdr.ScVal.scvU32(PRICES_RECORDS)], server, network));
    if (samples.length > 0) return samples;
  } catch {
    // Fall through to lastprice.
  }
  return readLastPrice(contractId, symbol, network, server);
}

function withTimeout<T>(work: Promise<T>): Promise<T> {
  return Promise.race([
    work,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("Reflector read timed out.")), READ_TIMEOUT_MS)),
  ]);
}

function toSamples(value: PriceData | TwapSample[]): TwapSample[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function feedOf(value: PriceData | TwapSample[], nowSeconds: number): FeedMeta | null {
  const stats = computeTwapStats(toSamples(value));
  if (stats.lastPrice === null || stats.twap === null || stats.latestTimestamp === null) return null;
  return {
    price: stats.lastPrice,
    twap: stats.twap,
    deviationBps: stats.deviationBps,
    volatile: stats.volatile,
    timestamp: stats.latestTimestamp,
    stale: isStale(stats.latestTimestamp, nowSeconds),
  };
}

/**
 * XLM/USD is required. Each fiat rate (EUR, BRL, MXN, GBP, CAD) is optional and omitted if it does not answer. Never throws.
 * Rates are the latest oracle price; each feed also reports its ~1h TWAP, deviation and freshness.
 */
export async function fetchOraclePrices(
  read: FeedReader = readPrices,
  nowSeconds = Math.floor(Date.now() / 1000),
  network: NetworkConfig = getNetwork(),
): Promise<OraclePrices> {
  try {
    const contracts = reflectorContracts(network.name);
    const [xlm, ...fiat] = await Promise.allSettled([
      withTimeout(read(contracts.cex, "XLM")),
      ...FX_CURRENCIES.map((symbol) => withTimeout(read(contracts.fx, symbol))),
    ]);
    const xlmFeed = xlm.status === "fulfilled" ? feedOf(xlm.value, nowSeconds) : null;
    if (!xlmFeed) return unavailablePrices(network);
    const feeds: OraclePrices["feeds"] = { XLM: xlmFeed };
    const fxRates: Partial<Record<FxCurrency, number>> = {};
    FX_CURRENCIES.forEach((symbol, index) => {
      const result = fiat[index];
      const feed = result?.status === "fulfilled" ? feedOf(result.value, nowSeconds) : null;
      if (feed) {
        feeds[symbol] = feed;
        fxRates[symbol] = feed.price;
      }
    });
    return {
      available: true,
      xlmUsd: xlmFeed.price,
      eurUsd: fxRates.EUR ?? null,
      updatedAt: new Date(xlmFeed.timestamp * 1000).toISOString(),
      contractId: contracts.cex,
      cexContractId: contracts.cex,
      fxContractId: contracts.fx,
      cexExplorerUrl: explorerContractUrl(network, contracts.cex),
      fxExplorerUrl: explorerContractUrl(network, contracts.fx),
      feeds,
      fxRates,
      network: network.name,
    };
  } catch {
    return unavailablePrices(network);
  }
}

let cache: { at: number; network: string; value: OraclePrices } | null = null;

/** Cached for 5 minutes, which matches Reflector's 300 second resolution. A failed read is retried after 30 seconds. */
export async function cachedOraclePrices(now = Date.now(), read?: FeedReader): Promise<OraclePrices> {
  const network = getNetwork();
  const ttl = cache?.value.available ? REFLECTOR_TTL_MS : 30_000;
  if (cache && cache.network === network.name && now - cache.at < ttl) return cache.value;
  const value = await fetchOraclePrices(read, Math.floor(now / 1000), network);
  cache = { at: now, network: network.name, value };
  return value;
}

export function resetOracleCache(): void {
  cache = null;
}

export function reflectorExplorerUrl(): string {
  const network = getNetwork();
  return explorerContractUrl(network, reflectorContracts(network.name).cex);
}

export * from "@/lib/stellar/reflector-math";
