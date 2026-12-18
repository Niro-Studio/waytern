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
  unavailablePrices,
  type OraclePrices,
} from "@/lib/stellar/reflector";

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
