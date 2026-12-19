import { createHash } from "node:crypto";
import { Address, BASE_FEE, Contract, Keypair, nativeToScVal, rpc, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { getNetwork, getRegistryContractId, type NetworkConfig } from "@/lib/config";
import { toStroops } from "@/lib/money";

/**
 * Optional, non-blocking write side of waytern-registry. After an escrow settles, the server can record a
 * receipt on chain with a dedicated recorder key. It never throws: a missing config or an RPC hiccup returns
 * a result and the release or dispute flow carries on untouched. The key is only ever read from the environment.
 */

const sha256 = (value: string | Uint8Array) => createHash("sha256").update(value).digest();

/** SHA-256 of `escrow_contract:milestone_index`. Stable, so the contract's duplicate check makes recording idempotent. */
export function registryReceiptId(escrowContract: string, milestoneIndex: number): Buffer {
  return sha256(`${escrowContract}:${milestoneIndex}`);
}

/** SHA-256 of the evidence text or URL, as typed. */
export function registryEvidenceHash(evidence: string): Buffer {
  return sha256(evidence);
}

export type RegistryRecord = {
  kind: "receipt" | "dispute";
  campaignSlug: string;
  spotId: string;
  creator: string;
  sponsor: string;
  escrowContract: string;
  milestoneIndex: number;
  /** USDC amount of the milestone as text, for example "120.50". */
  amountUsdc: string;
  evidence: string;
  /** Only for disputes: true when the sponsor was refunded. */
  refundedToSponsor?: boolean;
};

export type RecordResult =
  | { recorded: true; hash: string }
  | { recorded: false; reason: "not_configured" | "invalid_input" | "failed" };

const bytes = (value: Buffer) => xdr.ScVal.scvBytes(value);
const text = (value: string) => nativeToScVal(value, { type: "string" });
const address = (value: string) => new Address(value).toScVal();

/** The contract call arguments, in the order the contract expects them. */
export function buildRecordArgs(record: RegistryRecord, caller: string): { method: string; args: xdr.ScVal[] } {
  const common = [
    address(caller),
    bytes(registryReceiptId(record.escrowContract, record.milestoneIndex)),
    text(record.campaignSlug),
    text(record.spotId),
    address(record.creator),
    address(record.sponsor),
    address(record.escrowContract),
    nativeToScVal(toStroops(record.amountUsdc), { type: "i128" }),
    bytes(registryEvidenceHash(record.evidence)),
  ];
  if (record.kind === "receipt") return { method: "record_receipt", args: common };
  return { method: "record_dispute", args: [...common, xdr.ScVal.scvBool(Boolean(record.refundedToSponsor))] };
}

export type RegistrySubmit = (input: { contractId: string; method: string; args: xdr.ScVal[]; signer: Keypair; network: NetworkConfig }) => Promise<string>;

export const submitToRegistry: RegistrySubmit = async ({ contractId, method, args, signer, network }) => {
  const server = new rpc.Server(network.rpcUrl);
  const account = await server.getAccount(signer.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: network.passphrase })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(60)
    .build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(signer);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") throw new Error("The registry transaction was rejected.");
  const done = await server.pollTransaction(sent.hash, { attempts: 10 });
  if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error("The registry transaction did not succeed.");
  return sent.hash;
};

type Deps = { submit?: RegistrySubmit; network?: NetworkConfig; contractId?: string | null; secret?: string | null };

/** Never throws. */
export async function recordInRegistry(record: RegistryRecord, deps: Deps = {}): Promise<RecordResult> {
  const contractId = deps.contractId === undefined ? getRegistryContractId() : deps.contractId;
  const secret = deps.secret === undefined ? process.env.WAYTERN_REGISTRY_RECORDER_SECRET?.trim() || null : deps.secret;
  if (!contractId || !secret) return { recorded: false, reason: "not_configured" };
  let signer: Keypair;
  let call: { method: string; args: xdr.ScVal[] };
  try {
    signer = Keypair.fromSecret(secret);
    call = buildRecordArgs(record, signer.publicKey());
  } catch {
    return { recorded: false, reason: "invalid_input" };
  }
  try {
    const hash = await (deps.submit ?? submitToRegistry)({ contractId, ...call, signer, network: deps.network ?? getNetwork() });
    return { recorded: true, hash };
  } catch {
    return { recorded: false, reason: "failed" };
  }
}
