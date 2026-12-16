# Waytern

Waytern helps a builder get sponsored to attend a tech event. The builder publishes one campaign. Each cost they still need — a flight, a room, a ticket — is a spot with a USDC price and a perk. A sponsor opens the public link, picks a spot, and pays that USDC into a Trustless Work single-release escrow on Stellar. The builder shares a link showing they were accepted. The sponsor approves it and releases the USDC to the builder before the trip.

This repository is the hackathon MVP. It is one flow, not a marketplace. It does not hold funds, and it does not invent fundraising totals.

## Architecture

```
Browser (Freighter via Stellar Wallets Kit)
  → Next.js route handlers
    → Postgres (campaign, spot, reservation, verified tx hash)
    → Trustless Work API (unsigned XDR only)
    → Stellar RPC / Horizon (submit the signed envelope and check it)
```

The server stores `TRUSTLESS_WORK_API_KEY` and uses it only to ask Trustless Work for an unsigned transaction. The sponsor or the builder signs that XDR in their own wallet. The server submits the signed envelope and checks the receipt. It never signs for a user and never holds a custodial or intermediate wallet.

Network-specific values live in `lib/config.ts` and are selected by `STELLAR_NETWORK=testnet|mainnet`. The default is testnet. Passphrases, RPC and Horizon URLs, the explorer URL, the USDC issuer and SAC, and the Trustless Work base URL are not copied into other modules. Optional env vars override one field.

| | Testnet (default) | Mainnet |
| --- | --- | --- |
| Passphrase | Test SDF Network ; September 2015 | Public Global Stellar Network ; September 2015 |
| RPC | https://soroban-testnet.stellar.org | https://mainnet.sorobanrpc.com |
| Horizon | https://horizon-testnet.stellar.org | https://horizon.stellar.org |
| Explorer | https://stellar.expert/explorer/testnet | https://stellar.expert/explorer/public |
| USDC issuer | Circle `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` | Circle `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN` |
| Trustless Work | https://dev.api.trustlesswork.com | https://api.trustlesswork.com |

Friendbot exists only on testnet. `getNetwork()` forces it off when `STELLAR_NETWORK=mainnet`.

### Escrow roles

One Trustless Work single-release escrow per sponsored spot, using their already-deployed contracts through the v1 REST API. This MVP does not deploy custom Soroban contracts.

| Role | Who |
| --- | --- |
| Approver | Sponsor |
| Release signer | The same sponsor |
| Service provider | Builder (submits the acceptance link) |
| Receiver | Builder (receives USDC) |
| Platform address | `PLATFORM_ADDRESS` (public key only) |
| Dispute resolver | `DISPUTE_RESOLVER_ADDRESS`, or `PLATFORM_ADDRESS` when that is unset |

The same address may be both approver and release signer. Trustless Work's whitepaper (section 6.2) allows one entity to hold more than one role, and their combined approve-and-release flow requires a wallet that is in both lists. The sponsor and the builder must be different accounts. The dispute resolver cannot be the sponsor or the builder.

v1's deploy body has separate `platformAddress` and `disputeResolver` fields, and the published example repeats one address, so the default is one platform public key for both. v2 contracts reject a dispute resolver that is also the platform (`ESCROW_DISPUTE_RESOLVER_OVERLAPS_WITH_OTHER_ROLE`). This MVP stays on v1 because v1 has a public mainnet host (`api.trustlesswork.com`) and a public testnet host (`dev.api.trustlesswork.com`). v2's beta host is testnet-only, so it cannot be switched to mainnet by configuration. If a v1 deploy is rejected because those roles overlap, set `DISPUTE_RESOLVER_ADDRESS` to a different public key that is not the sponsor, the builder, or the platform. Keep that secret offline. Disputes are not a product flow in this MVP.

Trustless Work charges a protocol fee of 0.3% on release. `PLATFORM_FEE_PERCENT` defaults to 0, so the builder receives about 99.7% of the spot price. The release check accepts a USDC payment to the builder greater than zero and no larger than the spot price.

### States

`available → pending → funded → approved → disbursed`, plus `failed`, `expired`, and `cancelled` on the sponsorship.

Reserving a spot locks the row with `SELECT … FOR UPDATE` and updates it only while it is still `available`. A partial unique index also allows only one open sponsorship (`pending`, `funded`, `approved`, `disbursed`) per spot. A reservation lasts `RESERVATION_TTL_SECONDS` (default 15 minutes). On expiry, Waytern reads the escrow's USDC balance from the SAC. If the balance covers the spot, the spot becomes `funded` and is not offered again. If it does not, the sponsorship expires and the spot is `available`. If that chain read fails, the spot stays `pending`.

A cancelled deploy signature, before a contract id exists, returns the spot to `available` and does not mark it funded. Cancelling a later signature clears the prepared XDR and leaves the reservation pending. A failed on-chain deploy with no contract id does the same as a cancel. A failed fund, evidence, approve, or release leaves the previous state so it can be retried.

Every submitted envelope is checked before the state moves:

- The hash is computed from the signed XDR and the configured passphrase. The client-supplied hash is not trusted.
- The signature must verify for the configured passphrase, and the fee payer must be the connected account.
- Horizon proves the transaction is on this network. RPC supplies the result, events, and return value.
- Fund must call the escrow and transfer exactly the spot amount of the configured USDC SAC from the sponsor to that escrow.
- Release must call the escrow and transfer USDC to the builder, within the bounds above.
- The same verified hash for the same sponsorship and operation is idempotent. A new release hash after `disbursed` is rejected.
- Before building an unsigned fund transaction, a missing account (`ACCOUNT_NOT_FOUND`) is reported separately from an account that exists without the USDC trustline (`MISSING_USDC_TRUSTLINE`).

The deploy contract id comes from the Trustless Work indexer (`savedEscrow.contractId`) or, if that is missing, from the RPC return value. Waytern then notifies the v1 indexer so the next unsigned transaction can find the escrow. Signing must use the exact XDR Waytern prepared. If a wallet rebuilds it, the hash will not match and the submit is rejected as `STALE_TRANSACTION`.

## Stellar tools

- [Trustless Work](https://docs.trustlesswork.com) single-release escrow (deploy, fund, change milestone status, approve, release, indexer). Already-deployed contracts only.
- [Stellar Wallets Kit](https://github.com/Creit-Tech/Stellar-Wallets-Kit) 2.x. The button says Connect Freighter. In this version of the kit, `FreighterModule` is the module id users still know as Freighter.
- `@stellar/stellar-sdk` for Horizon, Soroban RPC, XDR, signatures, and Friendbot.
- stellar.expert links for every verified hash.
- Circle testnet USDC, acquired from the testnet DEX when a path exists, otherwise from [the Circle faucet](https://faucet.circle.com/).

Reflector is not integrated. This MVP does not show a fiat estimate.

## Run it

Requirements: Node 22+, pnpm 10, Postgres 16 (Neon-compatible).

```bash
pnpm install
cp .env.example .env
```

Edit `.env`. Set `DATABASE_URL`. Set `PLATFORM_ADDRESS` to a Stellar public key and keep the secret offline. Leave `TRUSTLESS_WORK_API_KEY` empty until you want the on-chain cycle. Do not commit `.env`.

```bash
docker compose up -d          # or use your own Postgres; the compose file also creates waytern_test
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Open http://localhost:3000. The banner says Testnet. The seeded campaign is at `/c/example-cartago-hackathon`. It is example data: one fictional builder, one campaign, three spots of 100 USDC (flight, lodging, ticket), budget 800 USDC, deadline 31 Dec 2026. It is not a real traveler and not a measured total.

Create a real test campaign at `/campaigns/new`. Share `/c/<slug>`. A sponsor connects Freighter, reviews the amount, network, condition, and destination, then signs the deploy and the fund. The builder signs the evidence. The sponsor signs approve, then release. The spot shows Disbursed with hashes linked to stellar.expert.

```bash
pnpm test
pnpm typecheck
pnpm e2e:testnet
```

`pnpm test` uses `TEST_DATABASE_URL` or `postgres://waytern:waytern@127.0.0.1:5432/waytern_test`. It covers a wrong role on approve and release, a second release, an idempotent hash, a cancelled signature, a failed transaction that does not mark the spot funded, and two buyers racing for one spot.

### On-chain test

`pnpm e2e:testnet` refuses to run when `STELLAR_NETWORK=mainnet`. If `TRUSTLESS_WORK_API_KEY` is missing it exits with a message and does not touch the network. With a testnet key it:

1. Creates two keypairs (or reuses `E2E_BUILDER_SECRET` / `E2E_SPONSOR_SECRET`).
2. Funds them with Friendbot and opens Circle testnet USDC trustlines.
3. Tries to buy `E2E_SPOT_USDC` (default 1) from the testnet DEX. If no path exists, it writes the public keys' secrets to `.e2e-wallets.local.json` (mode 600, gitignored) and tells you to request USDC at https://faucet.circle.com/ for the sponsor public key, then rerun. Circle does not offer a programmatic mint for that faucet. The file is never printed.
4. Runs deploy → fund → evidence → approve → release on a labeled example campaign, plus a cancelled signature and a rejected second release.
5. Prints hashes, stellar.expert links, and the USDC balances before and after.

The e2e campaign is marked as example data. It is not a real fundraiser.

## Environment

See `.env.example`. No secret belongs in git.

| Variable | Purpose |
| --- | --- |
| `STELLAR_NETWORK` | `testnet` (default) or `mainnet` |
| `STELLAR_NETWORK_PASSPHRASE` | Optional override |
| `STELLAR_RPC_URL` | Optional override |
| `STELLAR_HORIZON_URL` | Optional override |
| `STELLAR_EXPLORER_URL` | Optional override |
| `STELLAR_FRIENDBOT_URL` | Optional override. Ignored on mainnet |
| `STELLAR_USDC_CODE` | Optional override. Default `USDC` |
| `STELLAR_USDC_ISSUER` | Optional override of the Circle issuer for the selected network |
| `STELLAR_USDC_CONTRACT_ID` | Optional override of the USDC SAC |
| `TRUSTLESS_WORK_API_URL` | Optional override. Default is dev.api on testnet and api.trustlesswork.com on mainnet |
| `TRUSTLESS_WORK_API_KEY` | Secret. Server only. Builds unsigned XDRs |
| `PLATFORM_ADDRESS` | Public key. Platform role. Default dispute resolver |
| `DISPUTE_RESOLVER_ADDRESS` | Optional public key if it must differ from the platform |
| `DATABASE_URL` | Postgres connection string. `prepare: false` for the Neon pooler |
| `RESERVATION_TTL_SECONDS` | 60–86400. Default 900 |
| `PLATFORM_FEE_PERCENT` | 0–100. Default 0 |
| `TRUSTLESS_MILESTONE_INDEX` | Default `0` |
| `E2E_BUILDER_SECRET` | Optional. e2e only. Never commit |
| `E2E_SPONSOR_SECRET` | Optional. e2e only. Never commit |
| `E2E_SPOT_USDC` | Optional. e2e spot price. Default `1` |
| `TEST_DATABASE_URL` | Optional. Test database. Default local `waytern_test` |

The local Docker password in `.env.example` is a development default, not a production secret.

## Testnet to mainnet

Do this only when you intend to move money. This repository defaults to testnet and `pnpm e2e:testnet` will not run on mainnet.

1. Set `STELLAR_NETWORK=mainnet`.
2. Use a **mainnet** Trustless Work API key. A testnet key will not work against `https://api.trustlesswork.com`. Do not point mainnet at `dev.api` or `beta.api`.
3. Put real XLM on every account that will sign. Fees and Soroban rent are paid in XLM. There is no Friendbot.
4. Each sponsor and each builder needs a trustline to Circle mainnet USDC (`GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN`).
5. Run one real **1 USDC** cycle and read every hash on https://stellar.expert/explorer/public before announcing the campaign. Confirm the 0.3% Trustless Work release fee, and any `PLATFORM_FEE_PERCENT`, on that 1 USDC release before publishing prices.
6. `PLATFORM_ADDRESS` and `DISPUTE_RESOLVER_ADDRESS` are public keys only. The secrets stay offline. This app cannot sign a dispute.
7. Do not present the example seed as a real campaign. Skip `pnpm db:seed` on mainnet; the seed refuses to run unless the network is testnet.
8. **This code is not audited.** It does not custody funds, and it does not promise refunds. A dispute is an offline action by the dispute-resolver key, not a button in this MVP.

## Not in this MVP

Passkeys, disputes as a product, partial payments, refunds, offramp, reputation, and a Reflector fiat quote. Activity on a campaign page comes only from verified transactions. Example numbers on the seeded campaign are labeled and are not measurements.
