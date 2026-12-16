import { getAppConfig } from "@/lib/config";
import { inspectAccount } from "@/lib/stellar/accounts";
import {
  getRpcTransaction,
  horizonServer,
  horizonTransaction,
  observeRpcTransaction,
  readUsdcBalance,
  submitAndWait,
} from "@/lib/stellar/chain";
import { buildUnsignedTransaction, indexTransaction } from "@/lib/trustless/client";
import type { SubmitDependencies } from "@/lib/domain/escrow-flow";
import type { ChainProbe } from "@/lib/domain/reserve";

export function liveProbe(): ChainProbe {
  return {
    escrowUsdcBalance: (contractId) => readUsdcBalance(contractId),
  };
}

export function livePrepareDeps() {
  const config = getAppConfig();
  const horizon = horizonServer(config.network);
  return {
    network: config.network,
    platformFeePercent: config.platformFeePercent,
    milestoneIndex: config.milestoneIndex,
    inspect: (address: string) =>
      inspectAccount(horizon, address, { code: config.network.usdcCode, issuer: config.network.usdcIssuer }),
    buildUnsigned: (request: { path: string; body: Record<string, unknown> }) =>
      buildUnsignedTransaction(request.path, request.body),
  };
}

export function liveSubmitDeps(): SubmitDependencies {
  const config = getAppConfig();
  return {
    network: config.network,
    reservationTtlSeconds: config.reservationTtlSeconds,
    fetchHorizon: (hash) => horizonTransaction(hash, config.network),
    submit: (tx) => submitAndWait(tx, config.network),
    getTransaction: (hash) => getRpcTransaction(hash, config.network),
    observe: observeRpcTransaction,
    indexTransaction,
  };
}
