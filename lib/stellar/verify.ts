import { humanizeEvents, scValToNative, StrKey, type xdr } from "@stellar/stellar-sdk";
import { AppError } from "@/lib/errors";
import { formatUsdc } from "@/lib/money";

export type TokenTransfer = {
  tokenContractId: string;
  from: string;
  to: string;
  amount: bigint;
};

type HumanEvent = {
  contractId?: string;
  topics: unknown[];
  data: unknown;
};

export function transfersFromHumanEvents(events: HumanEvent[]): TokenTransfer[] {
  const transfers: TokenTransfer[] = [];
  for (const event of events) {
    if (!event.contractId || event.topics[0] !== "transfer") continue;
    const from = event.topics[1];
    const to = event.topics[2];
    const amount = asBigInt(event.data);
    if (typeof from !== "string" || typeof to !== "string" || amount === null) continue;
    transfers.push({ tokenContractId: event.contractId, from, to, amount });
  }
  return transfers;
}

export function humanizeContractEvents(events: xdr.ContractEvent[]): HumanEvent[] {
  return humanizeEvents(events).map((event) => ({
    contractId: event.contractId,
    topics: event.topics,
    data: event.data,
  }));
}

function asBigInt(value: unknown): bigint | null {
  if (typeof value === "bigint") return value;
  if (typeof value === "number" && Number.isSafeInteger(value)) return BigInt(value);
  if (typeof value === "string" && /^-?\d+$/.test(value)) return BigInt(value);
  return null;
}

export function findContractId(value: unknown, depth = 0): string | null {
  if (depth > 6) return null;
  if (typeof value === "string" && StrKey.isValidContract(value)) return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findContractId(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) {
      const found = findContractId(item, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

export function contractIdFromReturnValue(value: xdr.ScVal | undefined): string | null {
  if (!value) return null;
  try {
    return findContractId(scValToNative(value));
  } catch {
    return null;
  }
}

export function assertExactUsdcTransfer(
  transfers: TokenTransfer[],
  expected: { tokenContractId: string; from: string; to: string; amount: bigint },
): void {
  const match = transfers.find(
    (transfer) =>
      transfer.tokenContractId === expected.tokenContractId &&
      transfer.from === expected.from &&
      transfer.to === expected.to &&
      transfer.amount === expected.amount,
  );
  if (!match) {
    const seen = transfers
      .map((transfer) => `${transfer.amount.toString()} of ${transfer.tokenContractId} from ${transfer.from} to ${transfer.to}`)
      .join("; ");
    throw new AppError(
      "TX_VERIFICATION_FAILED",
      `The transaction did not move exactly ${formatUsdc(expected.amount)} USDC from the sponsor to this escrow. Observed transfers: ${seen || "none"}.`,
      400,
    );
  }
}

export function assertReleasePayout(
  transfers: TokenTransfer[],
  expected: { tokenContractId: string; to: string; maxAmount: bigint },
  failureMessage = "The release transaction did not pay USDC to the builder. The spot was not marked disbursed.",
): bigint {
  const match = transfers.find(
    (transfer) =>
      transfer.tokenContractId === expected.tokenContractId &&
      transfer.to === expected.to &&
      transfer.amount > 0n &&
      transfer.amount <= expected.maxAmount,
  );
  if (!match) {
    throw new AppError("TX_VERIFICATION_FAILED", failureMessage, 400);
  }
  return match.amount;
}

export function assertInvokesContract(contractIds: string[], expected: string): void {
  if (!contractIds.includes(expected)) {
    throw new AppError(
      "TX_VERIFICATION_FAILED",
      "The transaction does not call the escrow contract for this spot.",
      400,
    );
  }
}
