/**
 * Public Stellar Mainnet evidence for Waytern. Identifiers only: the explorer address comes from the
 * network map in lib/config.ts, so no host is repeated here. Every value can be opened in Stellar Expert.
 */
export const MAINNET_PROOF = {
  lifecycle: {
    contract: "CCRQROZXK624B3BNX6TU7TXIIKH2LZTHT4UNYMPM3J66Y4QIMORDXXAS",
    releaseTx: "d2f16a676ec237f063628d2724cc5ce7f23033a6f6e1434c352c74175cae30c0",
  },
  dispute: {
    contract: "CCSU2V3C7HKYUMTU7JANECQ6HPWDWGMJVA6IMY2Y44D5AIXO66KQ46WA",
    resolutionTx: "17b39a2c64c70bc7abf8850c5035015fc8795693d79d0d8d36da5f62d470e3f7",
  },
} as const;
