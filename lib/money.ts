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

/** JSON number for Trustless Work. Amounts up to 1,000,000 USDC stay inside Number.MAX_SAFE_INTEGER at stroop scale. */
export function usdcJsonNumber(amount: string): number {
  const stroops = toStroops(amount);
  if (stroops > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new AppError("INVALID_AMOUNT", "That USDC amount is too large to encode safely.", 400);
  }
  return Number(stroops) / 10_000_000;
}

export const TWO_DECIMAL_MESSAGE = "Use at most 2 decimals.";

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
  const stroops = toStroops(trimmed);
  if (stroops <= 0n) return positive;
  if (stroops > toStroops("1000000")) return cap;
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
