import { AppError } from "@/lib/errors";

export const USDC_DECIMALS = 7;
const SCALE = 10_000_000n;

export function toStroops(amount: string): bigint {
  const trimmed = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new AppError("INVALID_AMOUNT", "Enter a USDC amount such as 100 or 100.5.", 400);
  }
  const [whole, fraction = ""] = trimmed.split(".");
  if (fraction.length > USDC_DECIMALS) {
    throw new AppError("INVALID_AMOUNT", "USDC supports at most 7 decimal places.", 400);
  }
  return BigInt(whole) * SCALE + BigInt(fraction.padEnd(USDC_DECIMALS, "0"));
}

export function formatUsdc(amount: string | bigint): string {
  const stroops = typeof amount === "bigint" ? amount : toStroops(amount);
  const negative = stroops < 0n;
  const absolute = negative ? -stroops : stroops;
  const whole = absolute / SCALE;
  const fraction = (absolute % SCALE).toString().padStart(USDC_DECIMALS, "0").replace(/0+$/, "");
  const text = fraction.length > 0 ? `${whole.toString()}.${fraction}` : whole.toString();
  return negative ? `-${text}` : text;
}

export const TWO_DECIMAL_MESSAGE = "Use at most 2 decimals.";

const CENT_SCALE = 100n;
const STROOPS_PER_CENT = 100_000n;

/** Integer cents. Extra zeros past the second decimal are ignored; any other extra digit is rejected. */
export function toCents(amount: string): bigint {
  const trimmed = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new AppError("INVALID_AMOUNT", "Enter a USDC amount such as 100 or 100.50.", 400);
  }
  const [whole, fraction = ""] = trimmed.split(".");
  if (/[1-9]/.test(fraction.slice(2))) {
    throw new AppError("INVALID_AMOUNT", TWO_DECIMAL_MESSAGE, 400);
  }
  return BigInt(whole) * CENT_SCALE + BigInt((fraction + "00").slice(0, 2));
}

export function formatCents(cents: bigint): string {
  const negative = cents < 0n;
  const absolute = negative ? -cents : cents;
  const whole = absolute / CENT_SCALE;
  const fraction = (absolute % CENT_SCALE).toString().padStart(2, "0");
  const text = `${whole.toString()}.${fraction}`;
  return negative ? `-${text}` : text;
}

export function readCents(amount: string): bigint | null {
  try {
    return toCents(amount);
  } catch {
    return null;
  }
}

export function sumCents(amounts: readonly string[]): bigint {
  return amounts.reduce((sum, amount) => sum + toCents(amount), 0n);
}

/** Exact 2-decimal string for a Trustless Work amount. Built from integer cents, never from a float. */
export function escrowAmount(amounts: readonly string[]): string {
  return formatCents(sumCents(amounts));
}

export function formatCampaignUsdc(amount: string): string {
  return formatCents(toCents(amount));
}

export function centsToStroops(cents: bigint): bigint {
  return cents * STROOPS_PER_CENT;
}

const PLAIN_DECIMAL = /^\d+(\.\d+)?$/;

export function campaignUsdcIssue(value: string, kind: "price" | "budget"): string | null {
  const trimmed = value.trim();
  const blank = kind === "price" ? "Enter a spot price in USDC." : "Enter a budget in USDC.";
  const positive = kind === "price" ? "Spot prices must be greater than 0 USDC." : "Budget must be greater than 0 USDC.";
  const cap = kind === "price"
    ? "Spot prices in this MVP are capped at 1,000,000 USDC."
    : "The trip budget in this MVP is capped at 1,000,000 USDC.";
  if (!trimmed || trimmed.startsWith("-") || !PLAIN_DECIMAL.test(trimmed)) return trimmed.startsWith("-") ? positive : blank;
  const fraction = trimmed.split(".")[1] ?? "";
  if (fraction.length > 2) return TWO_DECIMAL_MESSAGE;
  const cents = toCents(trimmed);
  if (cents <= 0n) return positive;
  if (cents > toCents("1000000")) return cap;
  return null;
}

export function assertPositiveUsdc(amount: string): string {
  const stroops = toStroops(amount);
  if (stroops <= 0n) {
    throw new AppError("INVALID_AMOUNT", "Spot prices must be greater than 0 USDC.", 400);
  }
  if (stroops > 1_000_000n * SCALE) {
    throw new AppError("INVALID_AMOUNT", "Spot prices in this MVP are capped at 1,000,000 USDC.", 400);
  }
  return formatUsdc(stroops);
}

/**
 * Display-only: an on-chain amount (up to 7 decimals, e.g. "0.997" after a fee) rounded half up to 2 decimals.
 * Unlike toCents it never rejects extra decimals, so it is safe for amounts read back from the database.
 */
export function formatOnchainAmount(amount: string): string {
  const stroops = toStroops(amount);
  return formatCents((stroops + STROOPS_PER_CENT / 2n) / STROOPS_PER_CENT);
}
