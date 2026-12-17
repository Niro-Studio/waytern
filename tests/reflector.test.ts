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
    expect(calls).toBe(2);
    await cachedOraclePrices(1_000 + 5 * 60 * 1000 + 1, counting);
    expect(calls).toBe(4);
  });
});
