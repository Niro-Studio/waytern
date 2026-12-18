import { beforeEach, describe, expect, it } from "vitest";
import {
  cachedOraclePrices,
  fetchOraclePrices,
  parsePriceData,
  priceFromI128,
  REFLECTOR_CEX_CONTRACT,
  REFLECTOR_FX_CONTRACT,
  resetOracleCache,
  usdToXlm,
  fiatToUsdc,
  computeTwapStats,
  isStale,
  reflectorContracts,
  REFLECTOR_CONTRACTS,
  STALE_AFTER_SECONDS,
  unavailablePrices,
  type OraclePrices,
} from "@/lib/stellar/reflector";
import { networkPreset } from "@/lib/config";

const ONE = 10n ** 14n;

describe("reflector conversions", () => {
  it("scales an i128 with 14 decimals to USD", () => {
    expect(priceFromI128(ONE)).toBe(1);
    expect(priceFromI128(12_345_678_900_000n)).toBeCloseTo(0.123456789, 9);
    expect(priceFromI128(ONE * 3n + ONE / 2n)).toBe(3.5);
  });

  it("rejects zero and negative prices", () => {
    expect(priceFromI128(0n)).toBeNull();
    expect(priceFromI128(-5n)).toBeNull();
  });

  it("converts USD to XLM and refuses without a price", () => {
    expect(usdToXlm(100, 0.25)).toBe(400);
    expect(usdToXlm(0, 0.25)).toBe(0);
    expect(usdToXlm(100, null)).toBeNull();
    expect(usdToXlm(100, 0)).toBeNull();
    expect(usdToXlm(-1, 0.25)).toBeNull();
  });

  it("parses PriceData and treats None as no price", () => {
    expect(parsePriceData({ price: 5n, timestamp: 10n })).toEqual({ price: 5n, timestamp: 10n });
    expect(parsePriceData(undefined)).toBeNull();
    expect(parsePriceData(null)).toBeNull();
    expect(parsePriceData({ price: "5", timestamp: 10n })).toBeNull();
  });
});

describe("reflector prices", () => {
  beforeEach(() => resetOracleCache());

  const read = async (contract: string) =>
    contract === REFLECTOR_CEX_CONTRACT ? { price: ONE / 4n, timestamp: 1_700_000_000n } : { price: ONE * 108n / 100n, timestamp: 1_700_000_000n };

  it("returns both prices from the two contracts", async () => {
    const prices = await fetchOraclePrices(read);
    expect(prices).toMatchObject({ available: true, xlmUsd: 0.25, eurUsd: 1.08, network: "testnet", contractId: REFLECTOR_CEX_CONTRACT });
    expect(prices.updatedAt).toBe(new Date(1_700_000_000_000).toISOString());
  });

  it("keeps XLM when the optional EUR read fails", async () => {
    const prices = await fetchOraclePrices(async (contract) => {
      if (contract === REFLECTOR_FX_CONTRACT) throw new Error("down");
      return read(contract);
    });
    expect(prices.available).toBe(true);
    expect(prices.eurUsd).toBeNull();
  });

  it("degrades to available: false when there is no XLM price or the RPC fails", async () => {
    expect((await fetchOraclePrices(async () => null)).available).toBe(false);
    const failed = await fetchOraclePrices(async () => {
      throw new Error("rpc down");
    });
    expect(failed).toMatchObject({ available: false, xlmUsd: null, eurUsd: null, updatedAt: null });
  });

  it("caches for five minutes", async () => {
    let calls = 0;
    const counting = async (contract: string) => {
      calls += 1;
      return read(contract);
    };
    await cachedOraclePrices(1_000, counting);
    await cachedOraclePrices(1_000 + 4 * 60 * 1000, counting);
    expect(calls).toBe(6);
    await cachedOraclePrices(1_000 + 5 * 60 * 1000 + 1, counting);
    expect(calls).toBe(12);
  });
});

describe("reflector fiat FX rates", () => {
  beforeEach(() => resetOracleCache());

  const rates: Record<string, bigint> = { EUR: 107_112n, BRL: 18_000n, MXN: 5_500n, GBP: 127_000n, CAD: 73_000n };
  const scaled = (value: bigint) => (ONE * value) / 100_000n;
  const read = async (contract: string, symbol: string) =>
    contract === REFLECTOR_CEX_CONTRACT
      ? { price: ONE / 4n, timestamp: 1_700_000_000n }
      : { price: scaled(rates[symbol]!), timestamp: 1_700_000_000n };

  it("parses EUR, BRL, MXN, GBP and CAD from the FX contract and keeps eurUsd and contractId", async () => {
    const prices = await fetchOraclePrices(read);
    expect(prices.fxContractId).toBe(REFLECTOR_FX_CONTRACT);
    expect(prices.contractId).toBe(REFLECTOR_CEX_CONTRACT);
    expect(prices.fxRates.EUR).toBeCloseTo(1.07112, 8);
    expect(prices.fxRates.BRL).toBeCloseTo(0.18, 8);
    expect(prices.fxRates.MXN).toBeCloseTo(0.055, 8);
    expect(prices.fxRates.GBP).toBeCloseTo(1.27, 8);
    expect(prices.fxRates.CAD).toBeCloseTo(0.73, 8);
    expect(prices.eurUsd).toBe(prices.fxRates.EUR);
  });

  it("omits a currency that fails without breaking availability", async () => {
    const prices = await fetchOraclePrices(async (contract, symbol) => {
      if (symbol === "BRL" || symbol === "GBP") throw new Error("down");
      return read(contract, symbol);
    });
    expect(prices.available).toBe(true);
    expect(Object.keys(prices.fxRates).sort()).toEqual(["CAD", "EUR", "MXN"]);
  });

  it("is unavailable with empty rates when XLM fails", async () => {
    const prices = await fetchOraclePrices(async (contract, symbol) => {
      if (contract === REFLECTOR_CEX_CONTRACT) throw new Error("down");
      return read(contract, symbol);
    });
    expect(prices.available).toBe(false);
    expect(prices.fxRates).toEqual({});
  });

  describe("fiatToUsdc", () => {
    let prices: OraclePrices;
    beforeEach(async () => {
      prices = await fetchOraclePrices(read);
    });

    it("converts local fiat to USDC rounded to 2 decimals", () => {
      expect(fiatToUsdc(250, "EUR", prices)).toBe(267.78);
      expect(fiatToUsdc(1000, "BRL", prices)).toBe(180);
      expect(fiatToUsdc(333.33, "MXN", prices)).toBe(18.33);
      expect(fiatToUsdc(0, "GBP", prices)).toBe(0);
    });

    it("passes USDC through, rounded", () => {
      expect(fiatToUsdc(100, "USDC", prices)).toBe(100);
      expect(fiatToUsdc(10.005, "USDC", unavailablePrices())).toBe(10.01);
    });

    it("returns null for bad amounts and for a currency without a rate", () => {
      expect(fiatToUsdc(Number.NaN, "EUR", prices)).toBeNull();
      expect(fiatToUsdc(-5, "EUR", prices)).toBeNull();
      expect(fiatToUsdc(100, "EUR", unavailablePrices())).toBeNull();
      expect(fiatToUsdc(100, "CAD", { ...prices, fxRates: { EUR: 1.07 } })).toBeNull();
    });
  });
});

describe("reflector mainnet contracts", () => {
  it("selects the Testnet and Mainnet CEX and FX contracts", () => {
    expect(reflectorContracts("testnet")).toEqual({
      cex: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63",
      fx: "CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W",
    });
    expect(reflectorContracts("mainnet")).toEqual({
      cex: "CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN",
      fx: "CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC",
    });
    expect(REFLECTOR_CONTRACTS.mainnet.cex).not.toBe(REFLECTOR_CONTRACTS.testnet.cex);
  });

  it("reads the Mainnet contracts and reports the network and explorer links", async () => {
    const seen: string[] = [];
    const network = { ...networkPreset("mainnet") };
    const prices = await fetchOraclePrices(
      async (contract) => {
        seen.push(contract);
        return { price: ONE / 4n, timestamp: 1_700_000_000n };
      },
      1_700_000_100,
      network,
    );
    expect(new Set(seen)).toEqual(new Set([REFLECTOR_CONTRACTS.mainnet.cex, REFLECTOR_CONTRACTS.mainnet.fx]));
    expect(prices.network).toBe("mainnet");
    expect(prices.cexContractId).toBe(REFLECTOR_CONTRACTS.mainnet.cex);
    expect(prices.fxContractId).toBe(REFLECTOR_CONTRACTS.mainnet.fx);
    expect(prices.cexExplorerUrl).toBe(`https://stellar.expert/explorer/public/contract/${REFLECTOR_CONTRACTS.mainnet.cex}`);
    expect(prices.fxExplorerUrl).toBe(`https://stellar.expert/explorer/public/contract/${REFLECTOR_CONTRACTS.mainnet.fx}`);
  });
});

describe("computeTwapStats", () => {
  const sample = (price: bigint, timestamp: number) => ({ price, timestamp: BigInt(timestamp) });

  it("averages samples and reports a calm feed", () => {
    const stats = computeTwapStats([sample(ONE, 300), sample(ONE + ONE / 100n, 600), sample(ONE - ONE / 100n, 900), sample(ONE, 1200)]);
    expect(stats.sampleCount).toBe(4);
    expect(stats.lastPrice).toBe(1);
    expect(stats.twap).toBe(1);
    expect(stats.deviationBps).toBe(0);
    expect(stats.volatile).toBe(false);
    expect(stats.latestTimestamp).toBe(1200);
  });

  it("takes the latest sample by timestamp whatever the order", () => {
    const stats = computeTwapStats([sample(ONE * 2n, 900), sample(ONE, 300), sample(ONE, 600)]);
    expect(stats.lastPrice).toBe(2);
    expect(stats.latestTimestamp).toBe(900);
  });

  it("flags more than 2% deviation as volatile", () => {
    const stats = computeTwapStats([sample(ONE, 300), sample(ONE, 600), sample(ONE, 900), sample((ONE * 110n) / 100n, 1200)]);
    expect(stats.deviationBps).toBeGreaterThan(200);
    expect(stats.volatile).toBe(true);
  });

  it("does not flag exactly 2%", () => {
    const stats = computeTwapStats([sample(ONE * 98n / 100n, 300), sample(ONE * 102n / 100n, 600), sample(ONE, 900)]);
    expect(stats.volatile).toBe(false);
    const edge = computeTwapStats([sample(ONE, 300), sample(ONE * 102n / 100n, 600)]);
    expect(edge.volatile).toBe(false);
  });

  it("handles fewer than 2 samples safely", () => {
    expect(computeTwapStats([sample(ONE * 3n, 300)])).toEqual({
      lastPrice: 3,
      twap: 3,
      deviationBps: 0,
      volatile: false,
      latestTimestamp: 300,
      sampleCount: 1,
    });
    expect(computeTwapStats([])).toEqual({ lastPrice: null, twap: null, deviationBps: 0, volatile: false, latestTimestamp: null, sampleCount: 0 });
    expect(computeTwapStats([sample(0n, 1), sample(-3n, 2)]).sampleCount).toBe(0);
  });
});

describe("reflector freshness and per-feed metadata", () => {
  beforeEach(() => resetOracleCache());

  it("marks a feed stale only after 15 minutes", () => {
    expect(STALE_AFTER_SECONDS).toBe(900);
    expect(isStale(1_000, 1_900)).toBe(false);
    expect(isStale(1_000, 1_901)).toBe(true);
  });

  it("returns price, twap, deviation, volatility, timestamp and stale per feed", async () => {
    const now = 1_700_000_000;
    const prices = await fetchOraclePrices(
      async (contract, symbol) => {
        if (contract === REFLECTOR_CEX_CONTRACT) {
          return [
            { price: ONE / 4n, timestamp: BigInt(now - 600) },
            { price: ONE / 4n, timestamp: BigInt(now - 300) },
            { price: (ONE * 30n) / 100n, timestamp: BigInt(now) },
          ];
        }
        return { price: symbol === "EUR" ? ONE : ONE / 2n, timestamp: BigInt(now - 1000) };
      },
      now,
    );
    expect(prices.feeds.XLM).toMatchObject({ price: 0.3, volatile: true, stale: false, timestamp: now });
    expect(prices.feeds.XLM!.twap).toBeCloseTo(0.2667, 3);
    expect(prices.feeds.XLM!.deviationBps).toBeGreaterThan(200);
    expect(prices.feeds.EUR).toMatchObject({ price: 1, twap: 1, deviationBps: 0, volatile: false, stale: true });
    expect(prices.xlmUsd).toBe(0.3);
  });

  it("falls back to a single lastprice sample", async () => {
    const prices = await fetchOraclePrices(async () => ({ price: ONE, timestamp: 1_700_000_000n }), 1_700_000_000);
    expect(prices.feeds.XLM).toMatchObject({ price: 1, twap: 1, volatile: false, stale: false });
  });
});
