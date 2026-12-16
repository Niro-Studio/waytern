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
      return sponsorship.approverAddress;
    case "release":
      return sponsorship.releaseSignerAddress;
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
    case "deploy":
    case "fund":
      return "Only the sponsor who reserved this spot can sign this transaction.";
  }
}
