# Waytern

**Help builders get there.** A builder publishes one campaign. A sponsor pays for one spot — a flight, a room, or a ticket — in USDC. The money sits in a Trustless Work single-release escrow on Stellar until the sponsor approves the acceptance evidence and releases it.

- App: [waytern-preview.vercel.app](https://waytern-preview.vercel.app) (Stellar testnet). The Trustless Work key is not set, so funding stops at “Sponsoring isn't open on this preview yet — the testnet escrow isn't connected.”
- Example campaign: [example-cartago-hackathon](https://waytern-preview.vercel.app/c/example-cartago-hackathon) (test USDC, labeled example data)

## Problem

A builder who is accepted to an event still has to pay for the flight, the room, or the ticket. A sponsor who wants to help has to trust that the money is used for that trip. A public page can show the ask, but it cannot hold the USDC or prove that a release happened.

## Solution

Waytern is one campaign per builder. Each cost they still need is a spot: what it covers on the trip, what the sponsor gets, and a USDC price. A sponsor opens the public link, connects Freighter, and pays that USDC into a Trustless Work single-release escrow. The builder shares a link showing they were accepted. The sponsor approves it and releases the USDC to the builder before the trip. The spot shows **Disbursed** only after the server has read the transaction on Stellar and checked the recipient and the amount. Waytern does not hold the funds.

## How it works

1. **Create a campaign.** The builder names the event, the deadline, the release condition, and the spots. The missing amount is the sum of the spot prices.
2. **Share the public page.** The page shows availability (`n/m left`) and progress (`raised of total USDC`). Activity comes only from verified transactions.
3. **Reserve one spot.** Reserving locks that spot. A second sponsor cannot buy the same spot while the reservation is open.
4. **Sign the escrow.** The sponsor reviews the amount, network, condition, and destination, then signs the deploy and the fund in Freighter. One escrow is funded per spot.
5. **Evidence, approval, release.** The builder submits the acceptance link. The sponsor approves, then releases. The page links each verified hash to [Stellar Expert](https://stellar.expert/explorer/testnet).

Without `TRUSTLESS_WORK_API_KEY`, step 4 stops before a reservation. The page says **Sponsoring isn't open on this preview yet — the testnet escrow isn't connected.**

## Architecture

```mermaid
flowchart LR
  B["Browser + Freighter"] --> N["Next.js route handlers"]
  N --> D["Postgres"]
  N -->|"unsigned XDR only"| T["Trustless Work API"]
  B -->|"signed envelope"| S["Stellar RPC and Horizon"]
  N -->|"reads and verifies"| S
  S --- E["Single-release escrow + USDC"]
```

- **Next.js**: screens and route handlers (App Router). The server builds unsigned transactions and checks receipts. It never signs for a sponsor or a builder.
- **Postgres**: campaigns, spots, reservations, and verified transaction hashes.
- **Freighter** through Stellar Wallets Kit: the sponsor and the builder sign in their own wallets.
- **Trustless Work**: already-deployed single-release contracts, reached through their v1 REST API. This repository does not ship a custom Soroban contract.
- **USDC on Stellar**: Circle USDC, 7 decimals. Testnet by default.

## Infrastructure and tech stack

| Layer | Technology |
| --- | --- |
| App | Next.js 15 (App Router), React 19, TypeScript, CSS variables, English UI |
| Data | Postgres (Neon-compatible) and Drizzle |
| Chain | Stellar testnet by default, `@stellar/stellar-sdk` |
| Wallets | Freighter via Stellar Wallets Kit 2.x. The button says Connect Freighter |
| Escrow | Trustless Work v1 single-release API. No custom contract |
| Asset | Circle USDC. Testnet issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` |
| Hosting | Intended as a Vercel preview. Not online yet; see the note at the top |
| Tests | Vitest against Postgres |

Network-specific values live in `lib/config.ts` and follow `STELLAR_NETWORK=testnet|mainnet`. The default is testnet.

| | Testnet (default) | Mainnet |
| --- | --- | --- |
| Passphrase | Test SDF Network ; September 2015 | Public Global Stellar Network ; September 2015 |
| RPC | https://soroban-testnet.stellar.org | https://mainnet.sorobanrpc.com |
| Horizon | https://horizon-testnet.stellar.org | https://horizon.stellar.org |
| Explorer | https://stellar.expert/explorer/testnet | https://stellar.expert/explorer/public |
| USDC issuer | Circle `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` | Circle `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN` |
| Trustless Work | https://dev.api.trustlesswork.com | https://api.trustlesswork.com |

Friendbot exists only on testnet. `getNetwork()` turns it off when `STELLAR_NETWORK=mainnet`.

## Trustless Work escrow

One single-release escrow per sponsored spot, using Trustless Work's already-deployed contracts. Waytern does not compile or deploy its own Soroban contract.

| Role | Who |
| --- | --- |
| Approver | Sponsor |
| Release signer | The same sponsor |
| Service provider | Builder (submits the acceptance link) |
| Receiver | Builder (receives USDC) |
| Platform address | `PLATFORM_ADDRESS` (public key only) |
| Dispute resolver | `DISPUTE_RESOLVER_ADDRESS`, or `PLATFORM_ADDRESS` when that is unset |

The same address may be both approver and release signer. The sponsor and the builder must be different accounts. The dispute resolver cannot be the sponsor or the builder. Disputes are not a button in this MVP. If a deploy is rejected because the platform and the dispute resolver overlap, set `DISPUTE_RESOLVER_ADDRESS` to a different public key and keep its secret offline.

Trustless Work charges a protocol fee of 0.3% on release. `PLATFORM_FEE_PERCENT` defaults to 0, so the builder receives about 99.7% of the spot price. The release check accepts a USDC payment to the builder greater than zero and no larger than the spot price.

States: `available → pending → funded → approved → disbursed`, plus `failed`, `expired`, and `cancelled` on the sponsorship.

Reserving a spot locks the row with `SELECT … FOR UPDATE` and updates it only while it is still `available`. A partial unique index allows only one open sponsorship per spot. A reservation lasts `RESERVATION_TTL_SECONDS` (default 15 minutes). On expiry, Waytern reads the escrow USDC balance. If the balance covers the spot, the spot becomes `funded` and is not offered again. If it does not, the sponsorship expires and the spot is `available`. If that chain read fails, the spot stays `pending`.

A cancelled deploy signature, before a contract id exists, returns the spot to `available`. The same verified hash for the same sponsorship and operation is idempotent. A second release hash after `disbursed` is rejected.

Before building an unsigned fund transaction, a missing account (`ACCOUNT_NOT_FOUND`) is reported separately from an account that exists without the USDC trustline (`MISSING_USDC_TRUSTLINE`).

The server stores `TRUSTLESS_WORK_API_KEY` and uses it only to ask Trustless Work for an unsigned transaction. When the key is absent, reserve and prepare return HTTP 503. The page says “Sponsoring isn't open on this preview yet — the testnet escrow isn't connected.” The error code stays in the server log. The fund button does not reserve the spot.

## Project structure

```
app/            routes, screens, and route handlers
components/     wallet and forms (client)
lib/config.ts   the only network map
lib/stellar/    the only place that imports @stellar/stellar-sdk
lib/trustless/  unsigned Trustless Work requests
lib/domain/     reservations, transitions, and escrow checks
drizzle/        SQL migration
scripts/        migrate, seed, and the testnet e2e script
tests/          Vitest
public/         logo-v3.svg, favicon-v3.svg, isotipo-v3.svg, hero-tag.svg
```

`@/` points at the repository root. Tests and scripts may import the Stellar SDK. Application code outside `lib/stellar` may not.

## Run locally

Requirements: Node 22+, pnpm 10, Postgres 16.

```bash
pnpm install
cp .env.example .env
```

Edit `.env`. Set `DATABASE_URL`. Set `PLATFORM_ADDRESS` to a Stellar public key and keep the secret offline. Leave `TRUSTLESS_WORK_API_KEY` empty until you want the on-chain cycle. Do not commit `.env`.

```bash
docker compose up -d          # or use your own Postgres; the compose file also creates waytern_test
pnpm db:migrate
pnpm db:seed
pnpm dev                      # http://localhost:3000
```

Environment variables (names only; values go in `.env` and in the host, never in git):

| Name | Scope | Purpose |
| --- | --- | --- |
| `STELLAR_NETWORK` | server | `testnet` (default) or `mainnet` |
| `STELLAR_NETWORK_PASSPHRASE`, `STELLAR_RPC_URL`, `STELLAR_HORIZON_URL`, `STELLAR_EXPLORER_URL`, `STELLAR_FRIENDBOT_URL` | server | Optional overrides. Friendbot is ignored on mainnet |
| `STELLAR_USDC_CODE`, `STELLAR_USDC_ISSUER`, `STELLAR_USDC_CONTRACT_ID` | server | Optional overrides of Circle USDC for the selected network |
| `TRUSTLESS_WORK_API_URL` | server | Optional override of the Trustless Work host |
| `TRUSTLESS_WORK_API_KEY` | server only | Secret. Builds unsigned XDRs. Leave unset to show "Sponsoring isn't open on this preview yet — the testnet escrow isn't connected." |
| `PLATFORM_ADDRESS` | server | Public key. Platform role and default dispute resolver |
| `DISPUTE_RESOLVER_ADDRESS` | server | Optional public key if it must differ from the platform |
| `DATABASE_URL` | server only | Postgres connection string |
| `RESERVATION_TTL_SECONDS` | server | 60–86400. Default 900 |
| `PLATFORM_FEE_PERCENT` | server | 0–100. Default 0 |
| `TRUSTLESS_MILESTONE_INDEX` | server | Default `0` |
| `E2E_BUILDER_SECRET`, `E2E_SPONSOR_SECRET` | scripts | Optional. e2e only. Never commit |
| `E2E_SPOT_USDC` | scripts | Optional e2e spot price. Default `1` |
| `TEST_DATABASE_URL` | tests | Optional. Default local `waytern_test` |

The local Docker password in `.env.example` is a development default, not a production secret.

Quality gate:

```bash
pnpm typecheck && pnpm test
pnpm build
pnpm e2e:testnet
```

`pnpm test` uses `TEST_DATABASE_URL` or `postgres://waytern:waytern@127.0.0.1:5432/waytern_test`. It covers a wrong role on approve and release, a second release, an idempotent hash, a cancelled signature, a failed transaction that does not mark the spot funded, two buyers racing for one spot, and the missing-key message.

## Testnet demo

`pnpm db:seed` inserts one labeled example and refuses to run unless `STELLAR_NETWORK=testnet`. The campaign is `/c/example-cartago-hackathon`: one fictional builder, budget 800 USDC, three spots of 100 USDC (flight, lodging, ticket), deadline 31 Dec 2026. It is not a real traveler and not a measured total.

`pnpm e2e:testnet` refuses to run when `STELLAR_NETWORK=mainnet`. If `TRUSTLESS_WORK_API_KEY` is missing it exits before Friendbot or database side effects. With a testnet key it:

1. Creates two keypairs (or reuses `E2E_BUILDER_SECRET` / `E2E_SPONSOR_SECRET`).
2. Funds them with Friendbot and opens Circle testnet USDC trustlines.
3. Tries to buy `E2E_SPOT_USDC` (default 1) from the testnet DEX. If no path exists, it writes the secrets to `.e2e-wallets.local.json` (mode 600, gitignored) and tells you to request USDC at https://faucet.circle.com/ for the sponsor public key, then rerun. The file is never printed.
4. Runs deploy, fund, evidence, approve, and release on a labeled example campaign, plus a cancelled signature and a rejected second release.
5. Prints hashes, stellar.expert links, and the USDC balances.

A separate Neon project, `waytern-testnet-preview` (`lucky-resonance-28128406`), holds only that labeled seed. It is not the local development database. Its password is not in git. `PLATFORM_ADDRESS` for that database is the testnet public key `GD4AL2247IX2C7U7SSRPIBVC6FKNV5NSNMHR3LQ5ZZYULGRGBKSF4GOJ`. The matching secret was discarded and is not stored in the app.

## Mainnet checklist

Do this only when you intend to move money. This repository defaults to testnet and `pnpm e2e:testnet` will not run on mainnet.

1. Set `STELLAR_NETWORK=mainnet`.
2. Use a mainnet Trustless Work API key. A testnet key will not work against `https://api.trustlesswork.com`.
3. Put real XLM on every account that will sign. There is no Friendbot.
4. Each sponsor and each builder needs a trustline to Circle mainnet USDC (`GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN`).
5. Run one real 1 USDC cycle and read every hash on https://stellar.expert/explorer/public before announcing the campaign.
6. `PLATFORM_ADDRESS` and `DISPUTE_RESOLVER_ADDRESS` are public keys only. The secrets stay offline.
7. Do not present the example seed as a real campaign. Skip `pnpm db:seed` on mainnet.
8. This code is not audited.

## Security

This code is **not audited**. It does not custody funds, and it does not promise refunds. A dispute is an offline action by the dispute-resolver key, not a button in this MVP. The server never signs a user transaction and never stores a wallet secret. Do not commit `.env`, `TRUSTLESS_WORK_API_KEY`, or an e2e secret.

Reflector is not integrated. This MVP does not show a fiat estimate. Passkeys, partial payments, refunds, offramp, and reputation are out of scope.

## Team

- Sebastián Ceciliano Piedra

Based in Costa Rica, building on Stellar.

## License

MIT.
