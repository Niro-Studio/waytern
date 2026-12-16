import { Horizon, NotFoundError } from "@stellar/stellar-sdk";
import { AppError } from "@/lib/errors";
import { formatUsdc, toStroops } from "@/lib/money";

export type UsdcInspection = {
  exists: boolean;
  hasTrustline: boolean;
  balanceStroops: bigint;
  nativeStroops: bigint;
};

export function isMissingAccountError(error: unknown): boolean {
  if (error instanceof NotFoundError) return true;
  if (typeof error === "object" && error !== null && "response" in error) {
    const status = (error as { response?: { status?: number } }).response?.status;
    return status === 404;
  }
  return false;
}

export function assertUsdcSpendable(inspection: UsdcInspection, amountStroops: bigint, issuer: string): void {
  if (!inspection.exists) {
    throw new AppError(
      "ACCOUNT_NOT_FOUND",
      "This Stellar account does not exist yet. Create it and fund it with XLM before paying. On testnet, Friendbot does that. This is not a missing USDC trustline.",
      400,
    );
  }
  if (!inspection.hasTrustline) {
    throw new AppError(
      "MISSING_USDC_TRUSTLINE",
      `This account exists, but it has no trustline for USDC issued by ${issuer}. Add that trustline before paying.`,
      400,
    );
  }
  if (inspection.balanceStroops < amountStroops) {
    throw new AppError(
      "INSUFFICIENT_USDC",
      `The USDC balance is ${formatUsdc(inspection.balanceStroops)} and this spot costs ${formatUsdc(amountStroops)}.`,
      400,
    );
  }
}

export function assertAccountExists(inspection: UsdcInspection): void {
  if (!inspection.exists) {
    throw new AppError(
      "ACCOUNT_NOT_FOUND",
      "This Stellar account does not exist yet. Create it and fund it with XLM before signing. On testnet, Friendbot does that. This is not a missing USDC trustline.",
      400,
    );
  }
  if (inspection.nativeStroops < 500_000n) {
    throw new AppError(
      "INSUFFICIENT_XLM",
      "This account needs a little XLM for the network fee. On testnet, use Friendbot.",
      400,
    );
  }
}

export async function inspectAccount(
  horizon: Horizon.Server,
  address: string,
  usdc: { code: string; issuer: string },
): Promise<UsdcInspection> {
  try {
    const account = await horizon.loadAccount(address);
    let hasTrustline = false;
    let balanceStroops = 0n;
    let nativeStroops = 0n;
    for (const line of account.balances) {
      if (line.asset_type === "native") {
        nativeStroops = toStroops(line.balance);
        continue;
      }
      if (line.asset_type === "liquidity_pool_shares") continue;
      if (line.asset_code === usdc.code && line.asset_issuer === usdc.issuer) {
        hasTrustline = true;
        balanceStroops = toStroops(line.balance);
      }
    }
    return { exists: true, hasTrustline, balanceStroops, nativeStroops };
  } catch (error) {
    if (isMissingAccountError(error)) {
      return { exists: false, hasTrustline: false, balanceStroops: 0n, nativeStroops: 0n };
    }
    throw new AppError("HORIZON_ERROR", "Horizon could not load this account. Try again.", 502);
  }
}
