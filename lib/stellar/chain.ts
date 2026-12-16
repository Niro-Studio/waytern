import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  Horizon,
  rpc,
  scValToBigInt,
  TransactionBuilder,
  humanizeEvents,
  type Transaction,
} from "@stellar/stellar-sdk";
import { getNetwork, type NetworkConfig } from "@/lib/config";
import { AppError } from "@/lib/errors";
import { contractIdFromReturnValue, transfersFromHumanEvents, type TokenTransfer } from "@/lib/stellar/verify";
import { invokedContractIds } from "@/lib/stellar/xdr";

const ZERO_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export function horizonServer(network: NetworkConfig = getNetwork()): Horizon.Server {
  return new Horizon.Server(network.horizonUrl);
}

export function rpcServer(network: NetworkConfig = getNetwork()): rpc.Server {
  return new rpc.Server(network.rpcUrl);
}

export async function readUsdcBalance(holder: string, network: NetworkConfig = getNetwork()): Promise<bigint> {
  const server = rpcServer(network);
  const contract = new Contract(network.usdcContractId);
  const tx = new TransactionBuilder(new Account(ZERO_ACCOUNT, "0"), {
    fee: BASE_FEE,
    networkPassphrase: network.passphrase,
  })
    .addOperation(contract.call("balance", new Address(holder).toScVal()))
    .setTimeout(30)
    .build();

  const simulation = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(simulation) || !simulation.result?.retval) {
    const message = rpc.Api.isSimulationError(simulation) ? simulation.error : "no return value";
    throw new AppError("CHAIN_READ_FAILED", `Could not read the USDC balance from Soroban RPC (${message}).`, 502);
  }
  return scValToBigInt(simulation.result.retval);
}

export type ObservedTransaction = {
  hash: string;
  successful: boolean;
  returnContractId: string | null;
  transfers: TokenTransfer[];
};

export async function horizonTransaction(
  hash: string,
  network: NetworkConfig = getNetwork(),
): Promise<{ successful: boolean } | null> {
  const response = await fetch(`${network.horizonUrl}/transactions/${hash}`);
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new AppError("HORIZON_ERROR", `Horizon returned HTTP ${response.status} while loading the transaction.`, 502);
  }
  const body = (await response.json()) as { successful?: boolean };
  return { successful: body.successful === true };
}

export async function submitAndWait(signed: Transaction, network: NetworkConfig = getNetwork()): Promise<rpc.Api.GetTransactionResponse> {
  const server = rpcServer(network);
  const sent = await server.sendTransaction(signed);
  if (sent.status === "ERROR") {
    throw new AppError("TX_REJECTED", `The Soroban RPC rejected the transaction before it was included. ${summarizeSendError(sent)}`, 400);
  }
  if (sent.status === "TRY_AGAIN_LATER") {
    throw new AppError("TX_TRY_AGAIN", "The network asked to retry this submission. Ask for a fresh signature and try again.", 503);
  }
  const result = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (result.status === rpc.Api.GetTransactionStatus.NOT_FOUND) {
    throw new AppError("TX_NOT_FOUND", "The transaction was submitted but the configured RPC never saw it.", 502);
  }
  return result;
}

export async function getRpcTransaction(hash: string, network: NetworkConfig = getNetwork()): Promise<rpc.Api.GetTransactionResponse> {
  return rpcServer(network).getTransaction(hash);
}

export function observeRpcTransaction(result: rpc.Api.GetTransactionResponse): ObservedTransaction {
  if (result.status === rpc.Api.GetTransactionStatus.NOT_FOUND) {
    throw new AppError("TX_NOT_FOUND", "The transaction is not on the configured RPC.", 502);
  }
  const transfers = transfersFromHumanEvents([
    ...humanizeEvents(result.events.contractEventsXdr.flat()),
    ...humanizeEvents(result.diagnosticEventsXdr ?? []),
  ]);
  const successful = result.status === rpc.Api.GetTransactionStatus.SUCCESS;
  return {
    hash: result.txHash,
    successful,
    returnContractId: successful ? contractIdFromReturnValue(result.returnValue) : null,
    transfers,
  };
}

export function contractsCalledBy(tx: Transaction): string[] {
  return invokedContractIds(tx);
}

function summarizeSendError(sent: rpc.Api.SendTransactionResponse): string {
  if (sent.status !== "ERROR") return "";
  try {
    return sent.errorResult?.toXDR("base64")?.slice(0, 180) ?? "";
  } catch {
    return "";
  }
}
