import { StrKey } from "@stellar/stellar-sdk";
import { AppError } from "@/lib/errors";

export function assertPublicKey(address: string, label: string): string {
  const trimmed = address.trim();
  if (!StrKey.isValidEd25519PublicKey(trimmed)) {
    throw new AppError("INVALID_ADDRESS", `${label} must be a Stellar public key starting with G.`, 400);
  }
  return trimmed;
}

export function assertContractId(contractId: string, label = "Contract"): string {
  const trimmed = contractId.trim();
  if (!StrKey.isValidContract(trimmed)) {
    throw new AppError("INVALID_CONTRACT", `${label} must be a Stellar contract id starting with C.`, 400);
  }
  return trimmed;
}

export function shortAddress(address: string): string {
  if (address.length < 12) return address;
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}
