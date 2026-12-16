import { AppError } from "@/lib/errors";
import { assertPublicKey } from "@/lib/stellar/addresses";

/**
 * Single-release roles for one sponsored spot.
 *
 * Approver and release signer are the same address: the sponsor.
 * Trustless Work's whitepaper (section 6.2) says roles may be the same entity,
 * and the v2 approve-and-release endpoint requires a wallet that is in both
 * lists. That is the configuration this product asked for.
 *
 * The builder is both service provider (submits the acceptance evidence) and
 * receiver (USDC is paid to them on release).
 *
 * The platform public key is the default dispute resolver, matching the product
 * brief. v2 contracts reject a dispute resolver that is also the platform
 * (ESCROW_DISPUTE_RESOLVER_OVERLAPS_WITH_OTHER_ROLE). This MVP calls the v1 API
 * (dev.api on testnet, api.trustlesswork.com on mainnet), whose deploy body has
 * separate platformAddress and disputeResolver fields and whose published
 * example repeats one address. If a deploy is rejected for overlap, set
 * DISPUTE_RESOLVER_ADDRESS to a different public key that is not the sponsor,
 * the builder, or the platform. The server stores only public keys.
 */
export type EscrowRoles = {
  approver: string;
  releaseSigner: string;
  serviceProvider: string;
  receiver: string;
  platformAddress: string;
  disputeResolver: string;
};

export function buildEscrowRoles(input: {
  sponsor: string;
  builder: string;
  platformAddress: string;
  disputeResolverAddress: string;
}): EscrowRoles {
  const sponsor = assertPublicKey(input.sponsor, "Sponsor address");
  const builder = assertPublicKey(input.builder, "Builder address");
  const platformAddress = assertPublicKey(input.platformAddress, "Platform address");
  const disputeResolver = assertPublicKey(input.disputeResolverAddress, "Dispute resolver address");

  if (sponsor === builder) {
    throw new AppError("SAME_PARTY", "The sponsor and the builder must be different Stellar accounts.", 400);
  }
  if (disputeResolver === sponsor || disputeResolver === builder) {
    throw new AppError(
      "DISPUTE_RESOLVER_CONFLICT",
      "The dispute resolver cannot be the sponsor or the builder. Use PLATFORM_ADDRESS or a separate public key.",
      500,
    );
  }

  return {
    approver: sponsor,
    releaseSigner: sponsor,
    serviceProvider: builder,
    receiver: builder,
    platformAddress,
    disputeResolver,
  };
}
