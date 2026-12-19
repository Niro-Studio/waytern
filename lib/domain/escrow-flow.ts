import { eq } from "drizzle-orm";
import { campaigns, chainTransactions, spots, sponsorships, type Campaign, type Sponsorship, type Spot } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import { explorerTxUrl, type NetworkConfig } from "@/lib/config";
import { AppError } from "@/lib/errors";
import { assertHttpUrl } from "@/lib/http";
import { centsToStroops, formatCampaignUsdc, formatCents, formatUsdc, toCents } from "@/lib/money";
import { assertAccountExists, assertUsdcSpendable, type UsdcInspection } from "@/lib/stellar/accounts";
import { assertSignedBy, parseTransaction, transactionHashHex, type SorobanGetTransactionResponse, type Transaction } from "@/lib/stellar/xdr";
import { contractsCalledBy, type ObservedTransaction } from "@/lib/stellar/chain";
import {
  assertExactUsdcTransfer,
  assertInvokesContract,
  assertReleasePayout,
} from "@/lib/stellar/verify";
import { buildEscrowRoles, type EscrowRoles } from "@/lib/trustless/roles";
import { trustlessRequestFor, type Distribution, type EscrowAction } from "@/lib/trustless/payloads";
import { assertActionAllowed } from "@/lib/domain/guards";
import { loadGroup, groupTotal } from "@/lib/domain/group";
import { assertDisputeReason, assertEvidenceNote, buildMultiMilestones } from "@/lib/domain/milestones";
import { applyFailedTransition, applyVerifiedTransition } from "@/lib/domain/transitions";
export type DisputeResolution = "refund" | "release";

export function assertResolution(value: unknown): DisputeResolution {
  if (value === "refund" || value === "release") return value;
  throw new AppError("INVALID_RESOLUTION", "Choose how to resolve the dispute: refund the sponsor or release to the creator.", 400);
}

/**
 * The single distribution a resolution pays: 100% of the gross escrow balance to one side.
 * Refund goes to the sponsor, release goes to the creator.
 * Trustless Work requires the distributions to add up to the escrow's current on-chain balance and deducts the
 * protocol and platform fees itself, so the fee percent is accepted for callers but never subtracted here.
 */
export function resolutionDistributions(
  resolution: DisputeResolution,
  sponsorship: Pick<Sponsorship, "sponsorAddress" | "receiverAddress">,
  amount: string,
  _platformFeePercent?: number,
): Distribution[] {
  void _platformFeePercent;
  return [
    {
      address: resolution === "refund" ? sponsorship.sponsorAddress : sponsorship.receiverAddress,
      amount: formatCents(toCents(amount)),
    },
  ];
}

export type EscrowContext = {
  campaign: Campaign;
  spot: Spot;
  sponsorship: Sponsorship;
  roles: EscrowRoles;
};

export type UnsignedBuilder = (request: { path: string; body: Record<string, unknown> }) => Promise<string>;

export type SubmitDependencies = {
  network: NetworkConfig;
  fetchHorizon: (hash: string) => Promise<{ successful: boolean } | null>;
  submit: (tx: Transaction) => Promise<SorobanGetTransactionResponse>;
  getTransaction: (hash: string) => Promise<SorobanGetTransactionResponse>;
  observe: (result: SorobanGetTransactionResponse) => ObservedTransaction;
  indexTransaction: (hash: string) => Promise<string | undefined>;
  reservationTtlSeconds: number;
};

export type Review = {
  amount: string;
  asset: string;
  issuer: string;
  network: string;
  passphrase: string;
  condition: string;
  destination: string;
  escrowContractId: string | null;
  approver: string;
  releaseSigner: string;
  disputeResolver: string;
  platformAddress: string;
};

export async function loadEscrowContext(db: Database, sponsorshipId: string): Promise<EscrowContext> {
  const [sponsorship] = await db.select().from(sponsorships).where(eq(sponsorships.id, sponsorshipId)).limit(1);
  if (!sponsorship) throw new AppError("NOT_FOUND", "That sponsorship does not exist.", 404);
  const [spot] = await db.select().from(spots).where(eq(spots.id, sponsorship.spotId)).limit(1);
  if (!spot) throw new AppError("NOT_FOUND", "That spot does not exist.", 404);
  const [campaign] = await db.select().from(campaigns).where(eq(campaigns.id, spot.campaignId)).limit(1);
  if (!campaign) throw new AppError("NOT_FOUND", "That campaign does not exist.", 404);
  return {
    campaign,
    spot,
    sponsorship,
    roles: buildEscrowRoles({
      sponsor: sponsorship.sponsorAddress,
      builder: campaign.builderAddress,
      platformAddress: sponsorship.platformAddress,
      disputeResolverAddress: sponsorship.disputeResolverAddress,
    }),
  };
}

export async function prepareEscrowAction(
  db: Database,
  input: {
    sponsorshipId: string;
    action: EscrowAction;
    signer: string;
    evidenceUrl?: string;
    evidenceNote?: string;
    disputeReason?: string;
    resolution?: string;
  },
  deps: {
    network: NetworkConfig;
    platformFeePercent: number;
    milestoneIndex: string;
    inspect: (address: string) => Promise<UsdcInspection>;
    buildUnsigned: UnsignedBuilder;
  },
): Promise<{ unsignedXdr: string; hash: string; review: Review }> {
  const context = await loadEscrowContext(db, input.sponsorshipId);
  if (context.campaign.network !== deps.network.name) {
    throw new AppError("WRONG_NETWORK", `This campaign is on ${context.campaign.network}.`, 409);
  }
  assertActionAllowed(input.action, context.sponsorship, input.signer);
  const multi = context.sponsorship.escrowMode === "multi";
  const group = await loadGroup(db, context.sponsorship, context.spot);

  let evidenceUrl: string | undefined;
  let evidenceNote: string | null = null;
  let disputeReason: string | null = null;
  let resolution: DisputeResolution | null = null;
  if (input.action === "resolve") {
    resolution = assertResolution(input.resolution);
  }
  if (input.action === "evidence") {
    if (!input.evidenceUrl) throw new AppError("INVALID_URL", "Add the acceptance evidence URL before signing.", 400);
    evidenceUrl = assertHttpUrl(input.evidenceUrl, "Acceptance evidence URL");
    evidenceNote = assertEvidenceNote(input.evidenceNote);
  }
  if (input.action === "dispute") {
    disputeReason = assertDisputeReason(input.disputeReason);
  }
  if (resolution === "refund") {
    const sponsor = await deps.inspect(context.sponsorship.sponsorAddress);
    assertAccountExists(sponsor);
    if (!sponsor.hasTrustline) {
      throw new AppError(
        "MISSING_USDC_TRUSTLINE",
        `The sponsor account has no trustline for USDC issued by ${deps.network.usdcIssuer}. The refund cannot be paid until that trustline exists.`,
        400,
      );
    }
  }
  if (input.action === "deploy") {
    assertAccountExists(await deps.inspect(input.signer));
  }
  if (input.action === "fund") {
    assertUsdcSpendable(
      await deps.inspect(input.signer),
      centsToStroops(toCents(multi ? groupTotal(group) : context.spot.priceUsdc)),
      deps.network.usdcIssuer,
    );
  }
  if (input.action === "release" || resolution === "release") {
    const receiver = await deps.inspect(context.sponsorship.receiverAddress);
    assertAccountExists(receiver);
    if (!receiver.hasTrustline) {
      throw new AppError(
        "MISSING_USDC_TRUSTLINE",
        `The builder account exists, but it has no trustline for USDC issued by ${deps.network.usdcIssuer}. Release cannot pay them until that trustline exists.`,
        400,
      );
    }
  }

  const request = trustlessRequestFor({
    action: input.action,
    signer: input.signer,
    engagementId: context.sponsorship.engagementId,
    mode: multi ? "multi" : "single",
    title: multi
      ? (context.campaign.title).slice(0, 140)
      : `${context.campaign.eventName ?? context.campaign.title} — ${context.spot.name}`.slice(0, 140),
    description: context.campaign.releaseCondition ?? context.spot.releaseCondition ?? "",
    roles: context.roles,
    amount: multi ? groupTotal(group) : context.spot.priceUsdc,
    milestones: multi
      ? buildMultiMilestones(
          group.map((member) => member.spot),
          context.campaign.releaseCondition,
        )
      : undefined,
    platformFeePercent: deps.platformFeePercent,
    milestoneIndex: multi ? String(context.sponsorship.milestoneIndex ?? 0) : deps.milestoneIndex,
    contractId: context.sponsorship.escrowContractId,
    evidenceUrl,
    distributions: resolution
      ? resolutionDistributions(resolution, context.sponsorship, context.spot.priceUsdc, deps.platformFeePercent)
      : undefined,
    network: deps.network,
  });
  const unsignedXdr = await deps.buildUnsigned(request);
  const parsed = parseTransaction(unsignedXdr, deps.network.passphrase);
  const hash = transactionHashHex(parsed);

  await db
    .update(sponsorships)
    .set({
      preparedAction: input.action,
      preparedHash: hash,
      preparedEvidenceUrl: evidenceUrl ?? null,
      preparedEvidenceNote: evidenceNote,
      preparedDisputeReason: disputeReason,
      preparedResolution: resolution,
      updatedAt: new Date(),
    })
    .where(eq(sponsorships.id, context.sponsorship.id));

  return {
    unsignedXdr,
    hash,
    review: reviewOf(context, deps.network, multi ? groupTotal(group) : context.spot.priceUsdc),
  };
}

export async function submitSignedAction(
  db: Database,
  input: { sponsorshipId: string; action: EscrowAction; signer: string; signedXdr: string; evidenceUrl?: string },
  deps: SubmitDependencies,
): Promise<{ idempotent: boolean; sponsorship: Sponsorship; spot: Spot; hash: string; explorerUrl: string }> {
  const tx = parseTransaction(input.signedXdr, deps.network.passphrase);
  assertSignedBy(tx, input.signer);
  const hash = transactionHashHex(tx);
  const explorerUrl = explorerTxUrl(hash, deps.network.explorerUrl);

  const [existing] = await db.select().from(chainTransactions).where(eq(chainTransactions.hash, hash)).limit(1);
  if (existing?.status === "verified" && existing.operation === input.action && existing.sponsorshipId === input.sponsorshipId) {
    const context = await loadEscrowContext(db, input.sponsorshipId);
    return { idempotent: true, sponsorship: context.sponsorship, spot: context.spot, hash, explorerUrl };
  }

  const context = await loadEscrowContext(db, input.sponsorshipId);
  if (context.sponsorship.preparedAction !== input.action || context.sponsorship.preparedHash !== hash) {
    throw new AppError(
      "STALE_TRANSACTION",
      "This signed transaction does not match the one just prepared. The wallet may have modified it. Request a new unsigned transaction and sign that exact XDR.",
      409,
    );
  }
  assertActionAllowed(input.action, context.sponsorship, input.signer);
  const multi = context.sponsorship.escrowMode === "multi";
  const group = await loadGroup(db, context.sponsorship, context.spot);
  const fundedAmount = multi ? groupTotal(group) : context.spot.priceUsdc;

  let observed: ObservedTransaction;
  const onHorizon = await deps.fetchHorizon(hash);
  if (onHorizon && !onHorizon.successful) {
    await applyFailedTransition(db, {
      sponsorshipId: input.sponsorshipId,
      action: input.action,
      hash,
      sourceAccount: input.signer,
      explorerUrl,
    });
    throw new AppError("TX_FAILED", "This transaction is already on the configured network and it failed. The spot was not advanced.", 400);
  }
  if (onHorizon?.successful) {
    observed = deps.observe(await deps.getTransaction(hash));
  } else {
    const submitted = await deps.submit(tx);
    observed = deps.observe(submitted);
  }

  if (observed.hash !== hash) {
    throw new AppError("TX_VERIFICATION_FAILED", "The network returned a different transaction hash than the one that was signed.", 400);
  }
  if (!observed.successful) {
    await applyFailedTransition(db, {
      sponsorshipId: input.sponsorshipId,
      action: input.action,
      hash,
      sourceAccount: input.signer,
      explorerUrl,
    });
    throw new AppError("TX_FAILED", "The transaction was included in a ledger and failed. The spot was not advanced.", 400);
  }

  const called = contractsCalledBy(tx);
  let contractId = context.sponsorship.escrowContractId;
  let payout: string | null = null;

  if (input.action === "deploy") {
    let indexed: string | undefined;
    try {
      indexed = await deps.indexTransaction(hash);
    } catch (error) {
      if (!observed.returnContractId) throw error;
    }
    contractId = indexed ?? observed.returnContractId;
    if (!contractId) {
      throw new AppError(
        "CONTRACT_ID_MISSING",
        `Deploy landed as ${hash}, but neither Trustless Work nor the transaction result included the escrow contract id. The spot stays pending.`,
        502,
      );
    }
  } else {
    if (!contractId) throw new AppError("INVALID_STATE", "This spot has no escrow contract yet.", 409);
    assertInvokesContract(called, contractId);
    if (input.action === "fund") {
      assertExactUsdcTransfer(observed.transfers, {
        tokenContractId: deps.network.usdcContractId,
        from: context.sponsorship.sponsorAddress,
        to: contractId,
        amount: centsToStroops(toCents(fundedAmount)),
      });
    }
    if (input.action === "release") {
      const paid = assertReleasePayout(observed.transfers, {
        tokenContractId: deps.network.usdcContractId,
        to: context.sponsorship.receiverAddress,
        maxAmount: centsToStroops(toCents(context.spot.priceUsdc)),
      });
      payout = formatUsdc(paid);
    }
    if (input.action === "resolve") {
      const resolution = assertResolution(context.sponsorship.preparedResolution);
      const recipient = resolution === "refund" ? context.sponsorship.sponsorAddress : context.sponsorship.receiverAddress;
      const paid = assertReleasePayout(
        observed.transfers,
        {
          tokenContractId: deps.network.usdcContractId,
          to: recipient,
          maxAmount: centsToStroops(toCents(context.spot.priceUsdc)),
        },
        resolution === "refund"
          ? "The resolution transaction did not refund USDC to the sponsor. The dispute was not marked resolved."
          : "The resolution transaction did not pay USDC to the creator. The dispute was not marked resolved.",
      );
      payout = formatUsdc(paid);
    }
    try {
      await deps.indexTransaction(hash);
    } catch {
      // The chain receipt is the source of truth. Indexing lets the next Trustless Work build see the escrow.
    }
  }

  const evidenceUrl =
    input.action === "evidence" ? assertHttpUrl(context.sponsorship.preparedEvidenceUrl ?? "", "Acceptance evidence URL") : null;
  const moved = input.action === "fund" || input.action === "release" || input.action === "resolve";
  const result = await applyVerifiedTransition(db, {
    sponsorshipId: input.sponsorshipId,
    action: input.action,
    hash,
    sourceAccount: input.signer,
    explorerUrl,
    contractId,
    amountUsdc: input.action === "fund" ? fundedAmount : payout,
    assetCode: moved ? deps.network.usdcCode : null,
    assetIssuer: moved ? deps.network.usdcIssuer : null,
    evidenceUrl,
    resolution: input.action === "resolve" ? assertResolution(context.sponsorship.preparedResolution) : null,
    reservationTtlSeconds: deps.reservationTtlSeconds,
  });
  return { idempotent: result.idempotent, sponsorship: result.sponsorship, spot: result.spot, hash, explorerUrl };
}

function reviewOf(context: EscrowContext, network: NetworkConfig, amount: string): Review {
  return {
    amount: formatCampaignUsdc(amount),
    asset: network.usdcCode,
    issuer: network.usdcIssuer,
    network: network.name,
    passphrase: network.passphrase,
    condition: context.campaign.releaseCondition ?? context.spot.releaseCondition ?? "",
    destination: context.sponsorship.receiverAddress,
    escrowContractId: context.sponsorship.escrowContractId,
    approver: context.sponsorship.approverAddress,
    releaseSigner: context.sponsorship.releaseSignerAddress,
    disputeResolver: context.sponsorship.disputeResolverAddress,
    platformAddress: context.sponsorship.platformAddress,
  };
}
