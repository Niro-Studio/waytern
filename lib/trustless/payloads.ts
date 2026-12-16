import type { NetworkConfig } from "@/lib/config";
import { usdcJsonNumber } from "@/lib/money";
import type { EscrowRoles } from "@/lib/trustless/roles";

export type EscrowAction = "deploy" | "fund" | "evidence" | "approve" | "release";

export function trustlessRequestFor(input: {
  action: EscrowAction;
  signer: string;
  engagementId: string;
  title: string;
  description: string;
  roles: EscrowRoles;
  amount: string;
  platformFeePercent: number;
  milestoneIndex: string;
  contractId?: string | null;
  evidenceUrl?: string | null;
  network: NetworkConfig;
}): { path: string; body: Record<string, unknown> } {
  const amount = usdcJsonNumber(input.amount);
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
          trustline: {
            symbol: input.network.usdcCode,
            address: input.network.usdcIssuer,
          },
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
  }
}
