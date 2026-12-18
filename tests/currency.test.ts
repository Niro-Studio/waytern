import { describe, expect, it } from "vitest";
import { convertUsdc, feedFor, formatDisplay, isDisplayCurrency, minutesSince } from "@/lib/currency";
import { fetchOraclePrices } from "@/lib/stellar/reflector";

const ONE = 10n ** 14n;
const prices = () =>
  fetchOraclePrices(async (_contract, symbol) => ({ price: symbol === "XLM" ? ONE / 4n : symbol === "EUR" ? (ONE * 108n) / 100n : ONE / 2n, timestamp: 1_700_000_000n }), 1_700_000_060);

describe("display currency conversion", () => {
  it("passes USDC through and converts with the oracle rates", async () => {
    const p = await prices();
    expect(convertUsdc(100, "USDC", null)).toBe(100);
    expect(convertUsdc(108, "EUR", p)).toBeCloseTo(100, 8);
    expect(convertUsdc(100, "XLM", p)).toBe(400);
    expect(convertUsdc(10, "BRL", p)).toBe(20);
  });

  it("returns null without a usable rate or amount", async () => {
    const p = await prices();
    expect(convertUsdc(100, "EUR", null)).toBeNull();
    expect(convertUsdc(100, "EUR", { ...p, fxRates: {} })).toBeNull();
    expect(convertUsdc(-1, "EUR", p)).toBeNull();
    expect(convertUsdc(1, "XLM", { ...p, xlmUsd: null })).toBeNull();
  });

  it("formats each currency and validates codes", () => {
    expect(formatDisplay(92.5, "EUR", "en-US")).toBe("€92.50");
    expect(formatDisplay(2140.4, "XLM", "en-US")).toBe("2,140 XLM");
    expect(formatDisplay(100, "USDC", "en-US")).toBe("$100 USDC");
    expect(isDisplayCurrency("XLM")).toBe(true);
    expect(isDisplayCurrency("JPY")).toBe(false);
  });

  it("picks the feed behind a currency and counts whole minutes", async () => {
    const p = await prices();
    expect(feedFor("EUR", p)?.price).toBeCloseTo(1.08, 8);
    expect(feedFor("USDC", p)?.price).toBe(0.25);
    expect(feedFor("EUR", null)).toBeNull();
    expect(minutesSince(1_000, 1_000_000 + 125_000)).toBe(2);
    expect(minutesSince(2_000, 1_000_000)).toBe(0);
  });
});
