import { Address, FeeBumpTransaction, Keypair, Transaction, TransactionBuilder } from "@stellar/stellar-sdk";
import type { rpc } from "@stellar/stellar-sdk";

export type { Transaction };
export type SorobanGetTransactionResponse = rpc.Api.GetTransactionResponse;
import { AppError } from "@/lib/errors";

export function parseTransaction(xdrString: string, passphrase: string): Transaction {
  let tx: Transaction | FeeBumpTransaction;
  try {
    tx = TransactionBuilder.fromXDR(xdrString, passphrase);
  } catch {
    throw new AppError("INVALID_XDR", "The transaction XDR could not be parsed for this network.", 400);
  }
  if (tx instanceof FeeBumpTransaction) {
    throw new AppError("UNEXPECTED_FEE_BUMP", "Waytern expected a regular transaction envelope.", 400);
  }
  return tx;
}

export function transactionHashHex(tx: Transaction): string {
  return Buffer.from(tx.hash()).toString("hex");
}

export function assertSignedBy(tx: Transaction, signer: string): void {
  const key = Keypair.fromPublicKey(signer);
  const hash = tx.hash();
  const signed = tx.signatures.some((signature) => {
    try {
      return key.verify(hash, signature.signature);
    } catch {
      return false;
    }
  });
  if (!signed) {
    throw new AppError(
      "SIGNATURE_NETWORK",
      "This signature does not match the connected wallet on the server's Stellar network. Confirm the wallet network and sign the original transaction.",
      400,
    );
  }
  if (tx.source !== signer) {
    throw new AppError("SIGNER_MISMATCH", "The transaction fee payer is not the connected wallet.", 400);
  }
}

export function signWithKeypair(unsignedXdr: string, keypair: Keypair, passphrase: string): string {
  const tx = parseTransaction(unsignedXdr, passphrase);
  tx.sign(keypair);
  return tx.toXDR();
}

export function invokedContractIds(tx: Transaction): string[] {
  const ids: string[] = [];
  for (const operation of tx.operations) {
    if (operation.type !== "invokeHostFunction") continue;
    if (operation.func.type !== "hostFunctionTypeInvokeContract") continue;
    ids.push(Address.fromScAddress(operation.func.invokeContract.contractAddress).toString());
  }
  return ids;
}

export function functionNames(tx: Transaction): string[] {
  const names: string[] = [];
  for (const operation of tx.operations) {
    if (operation.type !== "invokeHostFunction") continue;
    if (operation.func.type !== "hostFunctionTypeInvokeContract") continue;
    names.push(operation.func.invokeContract.functionName.toString());
  }
  return names;
}
