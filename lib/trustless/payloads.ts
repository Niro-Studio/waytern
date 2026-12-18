import type { NetworkConfig } from "@/lib/config";
import { escrowAmount } from "@/lib/money";
import type { EscrowRoles } from "@/lib/trustless/roles";

export const ESCROW_ACTIONS = ["deploy", "fund", "evidence", "approve", "release", "dispute"] as const;
export type EscrowAction = (typeof ESCROW_ACTIONS)[number];
export type EscrowMode = "single" | "multi";

export type MultiMilestone = { description: string; amount: string };

export type TrustlessRequestInput = {
  action: EscrowAction;
  mode?: EscrowMode;
  signer: string;
  engagementId: string;
  title: string;
  description: string;
  roles: EscrowRoles;
  /** Amount of the single milestone, or the total held by a multi-release escrow when funding. */
  amount: string;
  /** Multi-release only: every milestone of the contract, in order. Needed to deploy. */
  milestones?: MultiMilestone[];
  platformFeePercent: number;
  milestoneIndex: string;
  contractId?: string | null;
  evidenceUrl?: string | null;
  network: NetworkConfig;
};

export function trustlessRequestFor(input: TrustlessRequestInput): { path: string; body: Record<string, unknown> } {
  return input.mode === "multi" ? multiRelease(input) : singleRelease(input);
}

function trustline(network: NetworkConfig) {
  // Soroban escrows move the asset through its Stellar Asset Contract, so the trustline points at the SAC (C...).
  return { address: network.usdcContractId, symbol: network.usdcCode };
}

function singleRelease(input: TrustlessRequestInput): { path: string; body: Record<string, unknown> } {
  const amount = Number(escrowAmount([input.amount]));
  switch (input.action) {
    case "deploy":
      return {
        path: "/deployer/single-release",
        body: {
          signer: input.signer,
          engagementId: input.engagementId,
          title: input.title,
          description: input.description,
          roles: {
            approver: input.roles.approver,
            serviceProvider: input.roles.serviceProvider,
            platformAddress: input.roles.platformAddress,
            releaseSigner: input.roles.releaseSigner,
            disputeResolver: input.roles.disputeResolver,
            receiver: input.roles.receiver,
          },
          amount,
          platformFee: input.platformFeePercent,
          milestones: [{ description: input.description }],
          trustline: trustline(input.network),
        },
      };
    case "fund":
      return {
        path: "/escrow/single-release/fund-escrow",
        body: {
          contractId: input.contractId,
          signer: input.signer,
          amount,
        },
      };
    case "evidence":
      return {
        path: "/escrow/single-release/change-milestone-status",
        body: {
          contractId: input.contractId,
          milestoneIndex: input.milestoneIndex,
          newStatus: "Completed",
          newEvidence: input.evidenceUrl,
          serviceProvider: input.signer,
        },
      };
    case "approve":
      return {
        path: "/escrow/single-release/approve-milestone",
        body: {
          contractId: input.contractId,
          milestoneIndex: input.milestoneIndex,
          approver: input.signer,
        },
      };
    case "release":
      return {
        path: "/escrow/single-release/release-funds",
        body: {
          contractId: input.contractId,
          releaseSigner: input.signer,
        },
      };
    case "dispute":
      return {
        path: "/escrow/single-release/dispute-escrow",
        body: {
          contractId: input.contractId,
          signer: input.signer,
        },
      };
  }
}

/**
 * Multi-release escrow: one contract, one milestone per spot, each with its own amount and its own release.
 * Paths follow the Trustless Work multi-release API: deployer/multi-release and escrow/multi-release/*.
 */
function multiRelease(input: TrustlessRequestInput): { path: string; body: Record<string, unknown> } {
  switch (input.action) {
    case "deploy": {
      const milestones = input.milestones ?? [];
      return {
        path: "/deployer/multi-release",
        body: {
          signer: input.signer,
          engagementId: input.engagementId,
          title: input.title,
          description: input.description,
          roles: {
            approver: input.roles.approver,
            serviceProvider: input.roles.serviceProvider,
            platformAddress: input.roles.platformAddress,
            releaseSigner: input.roles.releaseSigner,
            disputeResolver: input.roles.disputeResolver,
          },
          platformFee: input.platformFeePercent,
          milestones: milestones.map((milestone) => ({
            description: milestone.description,
            amount: Number(escrowAmount([milestone.amount])),
            receiver: input.roles.receiver,
          })),
          trustline: trustline(input.network),
        },
      };
    }
    case "fund":
      return {
        path: "/escrow/multi-release/fund-escrow",
        body: {
          contractId: input.contractId,
          signer: input.signer,
          amount: Number(escrowAmount([input.amount])),
        },
      };
    case "evidence":
      return {
        path: "/escrow/multi-release/change-milestone-status",
        body: {
          contractId: input.contractId,
          milestoneIndex: input.milestoneIndex,
          newStatus: "Completed",
          newEvidence: input.evidenceUrl,
          serviceProvider: input.signer,
        },
      };
    case "approve":
      return {
        path: "/escrow/multi-release/approve-milestone",
        body: {
          contractId: input.contractId,
          milestoneIndex: input.milestoneIndex,
          approver: input.signer,
        },
      };
    case "release":
      return {
        path: "/escrow/multi-release/release-milestone-funds",
        body: {
          contractId: input.contractId,
          milestoneIndex: input.milestoneIndex,
          releaseSigner: input.signer,
        },
      };
    case "dispute":
      return {
        path: "/escrow/multi-release/dispute-milestone",
        body: {
          contractId: input.contractId,
          milestoneIndex: input.milestoneIndex,
          signer: input.signer,
        },
      };
  }
}
