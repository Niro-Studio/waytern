import { AppError } from "@/lib/errors";

/**
 * Every network-specific value lives here and is selected by STELLAR_NETWORK.
 * Environment variables override a single field. Do not copy issuers, passphrases,
 * or API hosts into other modules.
 */
export type NetworkName = "testnet" | "mainnet";

export type NetworkConfig = {
  name: NetworkName;
  passphrase: string;
  rpcUrl: string;
  horizonUrl: string;
  explorerUrl: string;
  friendbotUrl: string | null;
  usdcCode: string;
  usdcIssuer: string;
  usdcContractId: string;
  trustlessWorkApiUrl: string;
};

const NETWORKS: Record<NetworkName, NetworkConfig> = {
  testnet: {
    name: "testnet",
    passphrase: "Test SDF Network ; September 2015",
    rpcUrl: "https://soroban-testnet.stellar.org",
    horizonUrl: "https://horizon-testnet.stellar.org",
    explorerUrl: "https://stellar.expert/explorer/testnet",
    friendbotUrl: "https://friendbot.stellar.org",
    usdcCode: "USDC",
    usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    usdcContractId: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    trustlessWorkApiUrl: "https://dev.api.trustlesswork.com",
  },
  mainnet: {
    name: "mainnet",
    passphrase: "Public Global Stellar Network ; September 2015",
    rpcUrl: "https://mainnet.sorobanrpc.com",
    horizonUrl: "https://horizon.stellar.org",
    explorerUrl: "https://stellar.expert/explorer/public",
    friendbotUrl: null,
    usdcCode: "USDC",
    usdcIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
    usdcContractId: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
    trustlessWorkApiUrl: "https://api.trustlesswork.com",
  },
};

function override(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function getNetworkName(): NetworkName {
  const raw = (process.env.STELLAR_NETWORK ?? "testnet").trim().toLowerCase();
  if (raw !== "testnet" && raw !== "mainnet") {
    throw new AppError("INVALID_NETWORK", "STELLAR_NETWORK must be testnet or mainnet.", 500);
  }
  return raw;
}

export function networkPreset(name: NetworkName): NetworkConfig {
  return NETWORKS[name];
}

export function getNetwork(): NetworkConfig {
  const name = getNetworkName();
  const base = NETWORKS[name];
  return {
    name,
    passphrase: override("STELLAR_NETWORK_PASSPHRASE") ?? base.passphrase,
    rpcUrl: override("STELLAR_RPC_URL") ?? base.rpcUrl,
    horizonUrl: override("STELLAR_HORIZON_URL") ?? base.horizonUrl,
    explorerUrl: (override("STELLAR_EXPLORER_URL") ?? base.explorerUrl).replace(/\/$/, ""),
    friendbotUrl: name === "mainnet" ? null : (override("STELLAR_FRIENDBOT_URL") ?? base.friendbotUrl),
    usdcCode: override("STELLAR_USDC_CODE") ?? base.usdcCode,
    usdcIssuer: override("STELLAR_USDC_ISSUER") ?? base.usdcIssuer,
    usdcContractId: override("STELLAR_USDC_CONTRACT_ID") ?? base.usdcContractId,
    trustlessWorkApiUrl: (override("TRUSTLESS_WORK_API_URL") ?? base.trustlessWorkApiUrl).replace(/\/$/, ""),
  };
}

export type AppConfig = {
  network: NetworkConfig;
  platformAddress?: string;
  disputeResolverAddress?: string;
  reservationTtlSeconds: number;
  platformFeePercent: number;
  milestoneIndex: string;
};

export function getAppConfig(): AppConfig {
  const network = getNetwork();
  const platformAddress = override("PLATFORM_ADDRESS");
  const disputeResolverAddress = override("DISPUTE_RESOLVER_ADDRESS") ?? platformAddress;
  const ttl = Number(override("RESERVATION_TTL_SECONDS") ?? "900");
  const platformFeePercent = Number(override("PLATFORM_FEE_PERCENT") ?? "0");
  const milestoneIndex = override("TRUSTLESS_MILESTONE_INDEX") ?? "0";

  if (!Number.isInteger(ttl) || ttl < 60 || ttl > 86_400) {
    throw new AppError("INVALID_CONFIG", "RESERVATION_TTL_SECONDS must be an integer from 60 to 86400.", 500);
  }
  if (!Number.isFinite(platformFeePercent) || platformFeePercent < 0 || platformFeePercent > 100) {
    throw new AppError("INVALID_CONFIG", "PLATFORM_FEE_PERCENT must be a number from 0 to 100.", 500);
  }
  if (!/^\d+$/.test(milestoneIndex)) {
    throw new AppError("INVALID_CONFIG", "TRUSTLESS_MILESTONE_INDEX must be a non-negative integer.", 500);
  }

  return {
    network,
    platformAddress,
    disputeResolverAddress,
    reservationTtlSeconds: ttl,
    platformFeePercent,
    milestoneIndex,
  };
}

export function requirePlatformAddress(): { platformAddress: string; disputeResolverAddress: string } {
  const config = getAppConfig();
  if (!config.platformAddress || !config.disputeResolverAddress) {
    throw new AppError(
      "PLATFORM_ADDRESS_MISSING",
      "Set PLATFORM_ADDRESS to a Stellar public key. Keep the secret offline. The server never signs disputes or anything else.",
      500,
    );
  }
  return {
    platformAddress: config.platformAddress,
    disputeResolverAddress: config.disputeResolverAddress,
  };
}

export function explorerTxUrl(hash: string, explorerUrl = getNetwork().explorerUrl): string {
  return `${explorerUrl}/tx/${hash}`;
}

export function explorerAccountUrl(address: string, explorerUrl = getNetwork().explorerUrl): string {
  return `${explorerUrl}/account/${address}`;
}

export function explorerContractUrl(contractId: string, explorerUrl = getNetwork().explorerUrl): string {
  return `${explorerUrl}/contract/${contractId}`;
}

/**
 * The waytern-registry contract, when one is deployed for this network. WAYTERN_REGISTRY_CONTRACT_ID is tried before
 * NEXT_PUBLIC_WAYTERN_REGISTRY_CONTRACT_ID. Anything that is not a Soroban contract id counts as not configured,
 * so a typo can never break a page.
 */
export function getRegistryContractId(): string | null {
  const candidates = [override("WAYTERN_REGISTRY_CONTRACT_ID"), override("NEXT_PUBLIC_WAYTERN_REGISTRY_CONTRACT_ID")];
  return candidates.find((value): value is string => Boolean(value && /^C[A-Z2-7]{55}$/.test(value))) ?? null;
}

/** True when the server can ask Trustless Work for an unsigned escrow transaction. The key itself stays on the server. */
export function isEscrowConfigured(): boolean {
  return Boolean(process.env.TRUSTLESS_WORK_API_KEY?.trim());
}
