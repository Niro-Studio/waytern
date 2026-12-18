import {
  FX_CURRENCIES,
  REFLECTOR_CEX_CONTRACT,
  REFLECTOR_FX_CONTRACT,
  REFLECTOR_NETWORK,
  priceFromI128,
  type FxCurrency,
  type OraclePrices,
} from "@/lib/stellar/reflector-math";
import { networkPreset } from "@/lib/config";
import { Account, BASE_FEE, Contract, rpc, scValToNative, TransactionBuilder, xdr } from "@stellar/stellar-sdk";

// Reflector's contracts live on Testnet, so the RPC and passphrase always come from the testnet preset.
const TESTNET = networkPreset("testnet");
export const REFLECTOR_TTL_MS = 5 * 60 * 1000;
const READ_TIMEOUT_MS = 6000;
const ZERO_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";


export function unavailablePrices(): OraclePrices {
  return {
    available: false,
    xlmUsd: null,
    eurUsd: null,
    updatedAt: null,
    contractId: REFLECTOR_CEX_CONTRACT,
    fxContractId: REFLECTOR_FX_CONTRACT,
    fxRates: {},
    network: REFLECTOR_NETWORK,
  };
}

type PriceData = { price: bigint; timestamp: bigint } | null;

/** Parses the Option<PriceData> that lastprice returns. None comes back as undefined or null. */
export function parsePriceData(value: unknown): PriceData {
  if (!value || typeof value !== "object") return null;
  const { price, timestamp } = value as { price?: unknown; timestamp?: unknown };
  if (typeof price !== "bigint" || typeof timestamp !== "bigint") return null;
  return { price, timestamp };
}

function assetOther(symbol: string): xdr.ScVal {
  return xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(symbol)]);
}

export async function readLastPrice(
  contractId: string,
  symbol: string,
  server: rpc.Server = new rpc.Server(TESTNET.rpcUrl),
): Promise<PriceData> {
  const tx = new TransactionBuilder(new Account(ZERO_ACCOUNT, "0"), { fee: BASE_FEE, networkPassphrase: TESTNET.passphrase })
    .addOperation(new Contract(contractId).call("lastprice", assetOther(symbol)))
    .setTimeout(30)
    .build();
  const simulation = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(simulation) || !simulation.result?.retval) return null;
  return parsePriceData(scValToNative(simulation.result.retval));
}

function withTimeout<T>(work: Promise<T>): Promise<T> {
  return Promise.race([
    work,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("Reflector read timed out.")), READ_TIMEOUT_MS)),
  ]);
}

/** XLM/USD is required. Each fiat rate (EUR, BRL, MXN, GBP, CAD) is optional and omitted if it does not answer. Never throws. */
export async function fetchOraclePrices(
  read: (contractId: string, symbol: string) => Promise<PriceData> = readLastPrice,
): Promise<OraclePrices> {
  try {
    const [xlm, ...fiat] = await Promise.allSettled([
      withTimeout(read(REFLECTOR_CEX_CONTRACT, "XLM")),
      ...FX_CURRENCIES.map((symbol) => withTimeout(read(REFLECTOR_FX_CONTRACT, symbol))),
    ]);
    const xlmData = xlm.status === "fulfilled" ? xlm.value : null;
    const xlmUsd = xlmData ? priceFromI128(xlmData.price) : null;
    if (!xlmData || xlmUsd === null) return unavailablePrices();
    const fxRates: Partial<Record<FxCurrency, number>> = {};
    FX_CURRENCIES.forEach((symbol, index) => {
      const result = fiat[index];
      const data = result?.status === "fulfilled" ? result.value : null;
      const rate = data ? priceFromI128(data.price) : null;
      if (rate !== null) fxRates[symbol] = rate;
    });
    return {
      available: true,
      xlmUsd,
      eurUsd: fxRates.EUR ?? null,
      updatedAt: new Date(Number(xlmData.timestamp) * 1000).toISOString(),
      contractId: REFLECTOR_CEX_CONTRACT,
      fxContractId: REFLECTOR_FX_CONTRACT,
      fxRates,
      network: REFLECTOR_NETWORK,
    };
  } catch {
    return unavailablePrices();
  }
}

let cache: { at: number; value: OraclePrices } | null = null;

/** Cached for 5 minutes, which matches Reflector's 300 second resolution. A failed read is retried after 30 seconds. */
export async function cachedOraclePrices(
  now = Date.now(),
  read?: Parameters<typeof fetchOraclePrices>[0],
): Promise<OraclePrices> {
  const ttl = cache?.value.available ? REFLECTOR_TTL_MS : 30_000;
  if (cache && now - cache.at < ttl) return cache.value;
  const value = await fetchOraclePrices(read);
  cache = { at: now, value };
  return value;
}

export function resetOracleCache(): void {
  cache = null;
}

export function reflectorExplorerUrl(): string {
  return `https://stellar.expert/explorer/testnet/contract/${REFLECTOR_CEX_CONTRACT}`;
}

export * from "@/lib/stellar/reflector-math";
