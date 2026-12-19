# Architecture

Waytern is a Next.js app that lets people sponsor a creator, a team or an event with USDC held in a Soroban escrow on **Stellar Mainnet**. The server prepares and verifies. The people sign.

## System

```mermaid
flowchart LR
  subgraph Browser
    UI["Next.js App Router<br/>React 19, native CSS"]
    V3D["Three.js 3D sponsor surfaces"]
    WK["StellarWalletsKit<br/>G... Ed25519 wallet"]
  end

  subgraph Vercel["Next.js server"]
    PG["Pages and route handlers"]
    MW["middleware.ts<br/>rate limit on writes"]
  end

  DB[("Neon Postgres<br/>Drizzle ORM")]
  TW["Trustless Work Mainnet API<br/>unsigned escrow XDR"]
  RF["Reflector Mainnet oracles<br/>CEX/DEX and Fiat FX"]

  subgraph Stellar["Stellar Mainnet"]
    RPC["Soroban RPC"]
    HZ["Horizon"]
    ESC["Escrow contracts"]
    USDC["Circle USDC (SAC)"]
  end

  UI --> MW --> PG
  V3D --- UI
  WK --- UI
  PG --> DB
  PG -->|"build unsigned XDR"| TW
  PG -->|"simulate lastprice"| RPC
  RPC --- RF
  WK -->|"signed XDR"| PG
  PG -->|"submit and verify receipt"| RPC
  PG -->|"read ledger"| HZ
  ESC --- USDC
  TW -.->|"describes calls to"| ESC
```

| Piece | Role |
| --- | --- |
| Next.js App Router | Pages, route handlers and the API. Plain CSS, no UI framework. |
| Neon and Drizzle | Campaigns, spots, sponsorships, profiles, FX snapshots and one-time sign in nonces. The database stores USDC amounts only. |
| Trustless Work Mainnet | Builds unsigned Soroban escrow transactions: deploy, fund, evidence, approve, release, dispute, resolve. |
| Reflector Mainnet | Price oracles read by simulation: the external CEX/DEX feed for `XLM/USD` and the Fiat FX feed for local currency budgets. A 1 hour TWAP and a freshness guard sit on top. |
| StellarWalletsKit | The wallet connection. It asks the user's wallet to sign. |
| `waytern-registry` | Soroban contract deployed on Mainnet at [`CBHWVXPDAVVGGKWR76XZIHXFEXU7G2BQNIMI6555NHFNKCW2SQNAUSYD`](https://stellar.expert/explorer/public/contract/CBHWVXPDAVVGGKWR76XZIHXFEXU7G2BQNIMI6555NHFNKCW2SQNAUSYD). Records sponsorship receipts, evidence hashes and creator and sponsor reputation, and never holds USDC. See [its README](contracts/waytern-registry/README.md). |
| `middleware.ts` | Per-IP rate limit on every API write. |

## One escrow step

```mermaid
sequenceDiagram
  autonumber
  actor U as Person with a wallet
  participant W as App in the browser
  participant S as Waytern server
  participant T as Trustless Work
  participant C as Stellar Mainnet

  W->>U: Review: amount, USDC, network, destination
  U->>W: Confirm
  W->>S: prepare (action, signer)
  S->>T: Build the call
  T-->>S: Unsigned XDR
  S-->>W: Unsigned XDR
  W->>U: Wallet asks for a signature
  U-->>W: Signed XDR
  W->>S: submit
  S->>C: Send the transaction
  C-->>S: Receipt
  S->>S: Check recipient, amount, asset
  S-->>W: Confirmed with a Stellar Expert link
```

The button stays disabled while a step is pending, and the page shows pending, confirmed or error for each signature.

## Why standard `G...` wallets

Waytern settles Mainnet USDC from standard **`G...` Ed25519 Stellar accounts**, the same account type every Stellar wallet, exchange and explorer understands. We chose it on purpose, and did not split users across two separate wallets or passkeys, for these reasons:

- **One identity per person.** The `G...` address that signs in is the address that funds, receives the release and resolves a dispute. There is no second account to map or recover.
- **Circle USDC works as is.** The trustline and the balance live on that account, so a sponsor funds from the USDC they already hold.
- **Everything is checkable.** The server verifies the sender, the recipient, the amount and the asset against the public ledger, and anyone can repeat that in Stellar Expert.
- **Trustless Work expects it.** Its escrow roles (approver, service provider, release signer, dispute resolver) are plain Stellar addresses.
- **Less to get wrong.** One signing path means one set of failure states to explain in the interface.

Smart wallets and passkeys can be added later as another way to sign for the same kind of account, without changing the escrow model.

## Trust boundaries

- The server never holds a secret key, never signs for a user and never custodies USDC.
- A wallet session proves control of a `G...` address with an SEP-53 signature over a one-time challenge, and every sensitive route checks that the session matches the acting wallet.
- A payment is trusted only after the server reads it from the ledger.

See [SECURITY.md](SECURITY.md) for the full checklist and the responsible disclosure policy.
