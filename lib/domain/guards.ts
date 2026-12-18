import type { Sponsorship } from "@/lib/db/schema";
import { AppError } from "@/lib/errors";
import type { EscrowAction } from "@/lib/trustless/payloads";

function invalid(message: string): AppError {
  return new AppError("INVALID_STATE", message, 409);
}

export function assertActionAllowed(action: EscrowAction, sponsorship: Sponsorship, signer: string): void {
  const expected = signerFor(action, sponsorship);
  if (signer !== expected) {
    throw new AppError("WRONG_ROLE", wrongRoleMessage(action), 403);
  }
  if (sponsorship.escrowMode === "multi" && (action === "deploy" || action === "fund") && sponsorship.milestoneIndex !== 0) {
    throw new AppError("INVALID_STATE", "A whole-campaign escrow is deployed and funded once, from its first milestone.", 409);
  }
  if (sponsorship.disputedAt && action !== "dispute" && action !== "resolve") {
    throw invalid("This milestone is in dispute. It cannot move until the dispute resolver decides.");
  }

  switch (action) {
    case "deploy":
      if (sponsorship.status !== "pending") {
        throw invalid(`Deploy is only available while the reservation is pending. It is ${sponsorship.status}.`);
      }
      if (sponsorship.escrowContractId) {
        throw invalid("This reservation already has an escrow contract.");
      }
      return;
    case "fund":
      if (sponsorship.status !== "pending") {
        throw invalid(`Funding is only available while the reservation is pending. It is ${sponsorship.status}.`);
      }
      if (!sponsorship.escrowContractId) {
        throw invalid("Deploy the escrow before funding it.");
      }
      return;
    case "evidence":
      if (sponsorship.status !== "funded") {
        throw invalid("Evidence can be submitted once the spot is funded.");
      }
      if (sponsorship.evidenceSubmittedAt) {
        throw invalid("Evidence was already submitted for this spot.");
      }
      return;
    case "approve":
      if (sponsorship.status === "approved" || sponsorship.status === "disbursed") {
        throw invalid("This milestone was already approved.");
      }
      if (sponsorship.status !== "funded") {
        throw invalid("The sponsor can approve only after the spot is funded.");
      }
      if (!sponsorship.evidenceUrl) {
        throw invalid("The builder has not submitted evidence yet.");
      }
      return;
    case "release":
      if (sponsorship.status === "disbursed") {
        throw invalid("This spot was already disbursed. Funds cannot be released twice.");
      }
      if (sponsorship.status !== "approved") {
        throw invalid("The sponsor must approve the evidence before the funds can be released.");
      }
      return;
    case "dispute":
      if (sponsorship.status !== "funded" && sponsorship.status !== "approved") {
        throw invalid("A dispute can be opened only while the funds are held in escrow.");
      }
      if (sponsorship.disputedAt) {
        throw invalid("A dispute is already open for this milestone.");
      }
      return;
    case "resolve":
      if (!sponsorship.disputedAt) {
        throw invalid("There is no open dispute to resolve.");
      }
      if (sponsorship.status !== "funded" && sponsorship.status !== "approved") {
        throw invalid("This dispute can no longer be resolved. The funds are not held in escrow.");
      }
      return;
  }
}

function signerFor(action: EscrowAction, sponsorship: Sponsorship): string {
  switch (action) {
    case "deploy":
    case "fund":
      return sponsorship.sponsorAddress;
    case "evidence":
      return sponsorship.serviceProviderAddress;
    case "approve":
    case "dispute":
      return sponsorship.approverAddress;
    case "release":
      return sponsorship.releaseSignerAddress;
    case "resolve":
      return sponsorship.disputeResolverAddress;
  }
}

function wrongRoleMessage(action: EscrowAction): string {
  switch (action) {
    case "approve":
      return "Only the sponsor who reserved this spot can approve the evidence.";
    case "release":
      return "Only the sponsor who is the release signer can release these funds.";
    case "evidence":
      return "Only the builder can submit evidence for this spot.";
    case "dispute":
      return "Only the sponsor who funded this milestone can open a dispute.";
    case "resolve":
      return "Only the dispute resolver can resolve this dispute.";
    case "deploy":
    case "fund":
      return "Only the sponsor who reserved this spot can sign this transaction.";
  }
}
