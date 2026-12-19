import { Account, Address, BASE_FEE, Contract, rpc, scValToNative, TransactionBuilder, type xdr } from "@stellar/stellar-sdk";
import { explorerContractUrl, getNetwork, getRegistryContractId, type NetworkConfig } from "@/lib/config";
import { formatUsdc } from "@/lib/money";

/** Read side of the waytern-registry contract. Read only: it simulates, it never signs or submits. */

export const REGISTRY_CACHE_MS = 60_000;
export const REGISTRY_TIMEOUT_MS = 4_000;
const ZERO_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export type CreatorStats = { completedMilestones: number; disputedMilestones: number; totalUsdcEarned: bigint };
export type SponsorStats = { sponsoredMilestones: number; disputedMilestones: number; totalUsdcSponsored: bigint; totalUsdcRefunded: bigint };

/** `configured: false` means no contract id is set. `ok: false` means it is set but the read failed. Neither throws. */
export type RegistryRead<T> = { configured: false } | { configured: true; ok: false } | { configured: true; ok: true; value: T };

export type OnChainBadge = "verified_creator" | "zero_disputes" | "proven_track_record" | "verified_sponsor" | "community_backer";

/** Deterministic badges from the on-chain counts. Null or missing stats earn nothing. */
export function deriveOnChainBadges(creator: CreatorStats | null | undefined, sponsor: SponsorStats | null | undefined): OnChainBadge[] {
  const badges: OnChainBadge[] = [];
  if (creator) {
    if (creator.completedMilestones >= 1) badges.push("verified_creator");
    if (creator.completedMilestones >= 1 && creator.disputedMilestones === 0) badges.push("zero_disputes");
    if (creator.completedMilestones >= 3) badges.push("proven_track_record");
  }
  if (sponsor) {
    if (sponsor.sponsoredMilestones >= 1) badges.push("verified_sponsor");
    if (sponsor.sponsoredMilestones >= 3) badges.push("community_backer");
  }
  return badges;
}

/** Reads one method of the registry and returns its native value, or throws. Injected in tests. */
export type RegistryReader = (contractId: string, method: string, args: xdr.ScVal[]) => Promise<unknown>;

export function simulateRegistryRead(network: NetworkConfig = getNetwork(), server: rpc.Server = new rpc.Server(network.rpcUrl)): RegistryReader {
  return async (contractId, method, args) => {
    const tx = new TransactionBuilder(new Account(ZERO_ACCOUNT, "0"), { fee: BASE_FEE, networkPassphrase: network.passphrase })
      .addOperation(new Contract(contractId).call(method, ...args))
      .setTimeout(30)
      .build();
    const simulation = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(simulation) || !simulation.result?.retval) throw new Error("Registry read failed.");
    return scValToNative(simulation.result.retval);
  };
}

const cache = new Map<string, { at: number; value: unknown }>();

export function clearRegistryCache(): void {
  cache.clear();
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Registry read timed out.")), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

type Deps = { read?: RegistryReader; now?: number; contractId?: string | null; timeoutMs?: number };

async function cached<T>(key: string, parse: (raw: unknown) => T, method: string, makeArgs: () => xdr.ScVal[], deps: Deps): Promise<RegistryRead<T>> {
  const contractId = deps.contractId === undefined ? getRegistryContractId() : deps.contractId;
  if (!contractId) return { configured: false };
  const now = deps.now ?? Date.now();
  const hit = cache.get(`${contractId}:${key}`);
  if (hit && now - hit.at < REGISTRY_CACHE_MS) return { configured: true, ok: true, value: hit.value as T };
  try {
    const read = deps.read ?? simulateRegistryRead();
    const value = parse(await withTimeout(read(contractId, method, makeArgs()), deps.timeoutMs ?? REGISTRY_TIMEOUT_MS));
    cache.set(`${contractId}:${key}`, { at: now, value });
    return { configured: true, ok: true, value };
  } catch {
    return { configured: true, ok: false };
  }
}

function count(value: unknown): number {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return value;
  if (typeof value === "bigint" && value >= 0n && value <= BigInt(Number.MAX_SAFE_INTEGER)) return Number(value);
  throw new Error("Unexpected registry count.");
}

function amount(value: unknown): bigint {
  if (typeof value === "bigint" && value >= 0n) return value;
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return BigInt(value);
  throw new Error("Unexpected registry amount.");
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") throw new Error("Unexpected registry value.");
  return value as Record<string, unknown>;
}

export function parseCreatorStats(raw: unknown): CreatorStats {
  const r = record(raw);
  return { completedMilestones: count(r.completed_milestones), disputedMilestones: count(r.disputed_milestones), totalUsdcEarned: amount(r.total_usdc_earned) };
}

export function parseSponsorStats(raw: unknown): SponsorStats {
  const r = record(raw);
  return {
    sponsoredMilestones: count(r.sponsored_milestones),
    disputedMilestones: count(r.disputed_milestones),
    totalUsdcSponsored: amount(r.total_usdc_sponsored),
    totalUsdcRefunded: amount(r.total_usdc_refunded),
  };
}

export function getCreatorStats(address: string, deps: Deps = {}): Promise<RegistryRead<CreatorStats>> {
  return cached(`creator:${address}`, parseCreatorStats, "get_creator_stats", () => [new Address(address).toScVal()], deps);
}

export function getSponsorStats(address: string, deps: Deps = {}): Promise<RegistryRead<SponsorStats>> {
  return cached(`sponsor:${address}`, parseSponsorStats, "get_sponsor_stats", () => [new Address(address).toScVal()], deps);
}

export function getTotalReceipts(deps: Deps = {}): Promise<RegistryRead<number>> {
  return cached("total", count, "total_receipts", () => [], deps);
}

/** What the pages and the API send to the browser. Amounts are USDC text, never bigint. */
export type RegistryReputation = {
  configured: boolean;
  available: boolean;
  contractId: string | null;
  explorerUrl: string | null;
  creator: { completedMilestones: number; disputedMilestones: number; totalUsdc: string } | null;
  sponsor: { sponsoredMilestones: number; disputedMilestones: number; totalUsdc: string; refundedUsdc: string } | null;
  badges: OnChainBadge[];
};

export async function getRegistryReputation(address: string, deps: Deps = {}): Promise<RegistryReputation> {
  const contractId = deps.contractId === undefined ? getRegistryContractId() : deps.contractId;
  if (!contractId) return { configured: false, available: false, contractId: null, explorerUrl: null, creator: null, sponsor: null, badges: [] };
  const [creator, sponsor] = await Promise.all([getCreatorStats(address, { ...deps, contractId }), getSponsorStats(address, { ...deps, contractId })]);
  const explorerUrl = explorerContractUrl(contractId);
  if (!creator.configured || !creator.ok || !sponsor.configured || !sponsor.ok) {
    return { configured: true, available: false, contractId, explorerUrl, creator: null, sponsor: null, badges: [] };
  }
  return {
    configured: true,
    available: true,
    contractId,
    explorerUrl,
    creator: {
      completedMilestones: creator.value.completedMilestones,
      disputedMilestones: creator.value.disputedMilestones,
      totalUsdc: formatUsdc(creator.value.totalUsdcEarned),
    },
    sponsor: {
      sponsoredMilestones: sponsor.value.sponsoredMilestones,
      disputedMilestones: sponsor.value.disputedMilestones,
      totalUsdc: formatUsdc(sponsor.value.totalUsdcSponsored),
      refundedUsdc: formatUsdc(sponsor.value.totalUsdcRefunded),
    },
    badges: deriveOnChainBadges(creator.value, sponsor.value),
  };
}
