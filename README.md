<p align="center">
  <img src="docs/banner.png" alt="Waytern" width="100%" />
</p>

<p align="center">
  <b>Sponsor real people, trips, and projects. Backed by milestone escrows and live FX conversion on Stellar.</b>
</p>

<p align="center">
  <img alt="Networks: Stellar Mainnet and Testnet (USDC)" src="https://img.shields.io/badge/Stellar%20Mainnet%20%C2%B7%20Testnet-USDC-303880?style=for-the-badge&logo=stellar&logoColor=white" />
  <img alt="Tests: 144 passing" src="https://img.shields.io/badge/tests-144%20passing-FD7118?style=for-the-badge" />
  <img alt="Languages: EN and ES" src="https://img.shields.io/badge/i18n-EN%20%7C%20ES-0A1047?style=for-the-badge" />
</p>

Built for **Build Your Bridge** and **Stellar Hacks: Full Orbit**.

## Live demo

| Environment | URL |
| --- | --- |
| Preview (active branch) | https://waytern-preview-git-claude-serene-sagan-6rtg0d-cbiuxs-projects.vercel.app/ |
| Production | https://demo-waytern.vercel.app/ |
| Production (also live) | https://waytern-preview.vercel.app/ |

Production runs on **Stellar Mainnet** with Circle USDC (unaudited software; use small amounts). Preview branches run on **Stellar Testnet** with test USDC.

## What Waytern is

Waytern lets anyone back a person or a project and see exactly where the money goes.

A creator publishes a campaign and splits what they need into **spots**: a flight, a ticket, a piece of equipment, a stage of a project. Each spot has a USDC price and a clear condition for release. A sponsor picks a spot, pays in USDC, and the money is held in a Soroban escrow on Stellar through Trustless Work. It is released to the creator only after the sponsor approves the proof of delivery. Waytern never holds the funds and never signs for anyone. Every step is a transaction you can open on Stellar Expert.

### Campaign categories

- **Travel**: flights, rooms, and tickets to get someone to the place they were accepted to.
- **Events**: hackathons, conferences, meetups, and community gatherings.
- **Creators**: equipment, courses, and projects from builders, makers, and artists.
- **Sports**: athletes and teams who need gear, entry fees, and travel.

### Interactive 3D sponsor surfaces

A sponsor can see what their support looks like before paying. Waytern renders the sponsor surface in 3D with **Three.js**: a **laptop**, a **suitcase**, a **t-shirt**, a **jacket**, a **banner**, and a **lanyard**. Drag to rotate, pick a spot on the object, and your logo lands on it. A live 3D preview also runs while a creator builds the campaign, so they see the result before publishing. A flat fallback is used on devices that cannot run WebGL.

### Local-currency budgeting (Reflector Fiat FX)

On `/campaigns/new`, creators can budget in the money they actually think in. Next to each spot price there is a currency selector: **USDC, EUR, BRL, MXN, GBP, or CAD**. Type `250` in EUR and Waytern converts it live to USDC with the **Reflector Fiat FX oracle** on Stellar ([`CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W`](https://stellar.expert/explorer/testnet/contract/CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W)), read through a Soroban RPC simulation so nothing is signed or paid. The form shows the result as `≈ $267.78 USDC · Reflector FX on-chain` and submits that USDC amount. The escrow always settles in USDC, and the database only ever stores USDC. If a rate is not available, the form falls back to USDC and never blocks campaign creation.

### Interactive 3D tern flight hero

The landing page opens with a scroll-driven flight. A sculpted 3D **Waytern tern** glides along a 3D spline while a third-person chase camera follows it through volumetric clouds, with a luminous contrail, a sky that moves from deep blue to a sunrise, and soft film grain. Three beats tell the story as you scroll: the pitch, the problem (real public posts from builders selling sponsor space to fund a trip) and the solution. It is built with **Three.js** and **Framer Motion**, runs on phones with a lighter cloud and resolution budget, pauses when off screen, and falls back to a static layout when reduced motion is on or WebGL is not available. The closing banner reacts to mouse and touch.

### Image uploads and share previews

Profile photos, campaign covers and sponsor logos can be uploaded from a file picker, drag and drop, or a phone camera and gallery. Images (PNG, JPEG, WebP, SVG) are resized and compressed in the browser and stored as small data URLs, and an `https` link is still accepted. Every campaign page `/c/[slug]` also generates a branded Open Graph and X card with the title, category, goal, progress and open spots, and the root URL uses the official Waytern banner.

### Live XLM equivalent

Sponsors also see an up to date XLM equivalent next to a USDC amount, read from the Reflector external CEX/DEX oracle (XLM/USD).

### English and Spanish

The whole app, including errors from the server, is available in **English and Spanish**, with a language switch in the header.

## How it works

1. **Create a campaign.** The creator sets the goal, the deadline, the release condition, and the spots.
2. **Share the public page.** It shows progress, what each spot covers, and activity read only from verified transactions.
3. **Reserve a spot.** A reservation locks the spot, so two sponsors cannot pay for the same one.
4. **Deploy and fund the escrow.** The sponsor reviews the amount, network, and destination, then signs in their wallet.
5. **Proof, approval, release.** The creator submits proof. The sponsor approves and releases. A spot shows **Disbursed** only after the server has read the transaction on Stellar and checked the recipient and the amount.
6. **Disputes.** The sponsor can open a dispute while the funds are in escrow. The `disputeResolver` wallet can then refund 100% to the sponsor or release 100% to the creator, straight from the app.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser"]
    UI["Next.js App Router"]
    V3D["Three.js 3D viewer"]
    W["Stellar Wallets Kit / Freighter"]
  end

  API["API Routes"]
  DB[("Neon Postgres<br/>Drizzle ORM")]
  TW["Trustless Work Escrow API<br/>single-release and multi-release<br/>Soroban escrows"]
  RF["Reflector Oracle<br/>XLM/USD and EUR/USD feeds"]

  subgraph Stellar["Stellar Testnet"]
    HZ["Horizon"]
    RPC["Soroban RPC"]
  end

  UI --> API
  V3D --- UI
  W --- UI
  API --> DB
  API -->|"unsigned XDR only"| TW
  API -->|"live price reads"| RF
  RF --> RPC
  W -->|"signed transaction"| RPC
  API -->|"verify receipts"| HZ
  API -->|"verify receipts"| RPC
  TW -.->|"builds escrow calls"| RPC
```

The server builds unsigned transactions and verifies receipts. The sponsor, creator, and resolver sign in their own wallets.

## Escrow and milestone lifecycle

```mermaid
sequenceDiagram
  autonumber
  actor S as Sponsor
  participant A as Waytern API
  participant T as Trustless Work
  participant C as Stellar Testnet
  actor B as Creator
  actor R as disputeResolver

  S->>A: Reserve spot
  A->>T: Build deploy escrow
  T-->>A: Unsigned XDR
  A-->>S: Unsigned XDR
  S->>C: Sign and submit (Deploy escrow)
  C-->>A: Receipt verified

  S->>A: Fund
  A->>T: Build fund escrow
  S->>C: Sign and submit (Fund USDC)
  C-->>A: Receipt verified

  B->>A: Submit proof
  A->>T: Build change milestone status
  B->>C: Sign and submit (Proof)
  C-->>A: Receipt verified

  alt Sponsor approves
    S->>A: Approve milestone
    S->>C: Sign and submit (Approve)
    S->>A: Release funds
    S->>C: Sign and submit (Release)
    C-->>B: USDC paid to creator
    C-->>A: Receipt verified, spot Disbursed
  else Sponsor disputes
    S->>A: Open dispute
    S->>C: Sign and submit (Dispute)
    R->>A: Resolve dispute
    A->>T: Build resolve dispute
    R->>C: Sign and submit (Resolve)
    alt Refund 100% to sponsor
      C-->>S: USDC returned
    else Release 100% to creator
      C-->>B: USDC paid to creator
    end
    C-->>A: Receipt verified
  end
```

## Single-release and multi-release modes

```mermaid
flowchart TD
  P["Campaign sponsor spot"] --> Q{"What is the sponsor funding?"}

  Q -->|"One spot, one deliverable"| SR["Single-release escrow"]
  SR --> S1["Deploy and fund the spot price"]
  S1 --> S2["Creator submits proof"]
  S2 --> S3["Sponsor approves"]
  S3 --> S4["One release pays the creator"]

  Q -->|"Whole campaign, staged milestones"| MR["Multi-release escrow"]
  MR --> M1["Deploy once with one milestone per spot<br/>Fund the total once"]
  M1 --> M2["Milestone 0: proof, approve, release"]
  M2 --> M3["Milestone 1: proof, approve, release"]
  M3 --> M4["Each milestone pays out on its own"]

  SR -.-> D["A dispute on a spot or milestone<br/>is settled by the disputeResolver"]
  MR -.-> D
```

## Verified Stellar Testnet proof

These escrows were created with Waytern and Trustless Work on Stellar Testnet. Open any value in Stellar Expert to check it yourself.

### Single-release escrow ($1 USDC, fully disbursed)

Contract: [`CCJ5AJRN7CTOT7HOUQ6HAAGCRO4DUNRHVPBPQXHDSYB5EEEQNP6B7KLN`](https://stellar.expert/explorer/testnet/contract/CCJ5AJRN7CTOT7HOUQ6HAAGCRO4DUNRHVPBPQXHDSYB5EEEQNP6B7KLN)

| Step | Transaction |
| --- | --- |
| Deploy | [`73b3e80899ca5601f4c4e68506f9f868c6cd7119899973f34f54e2288f5e1874`](https://stellar.expert/explorer/testnet/tx/73b3e80899ca5601f4c4e68506f9f868c6cd7119899973f34f54e2288f5e1874) |
| Fund | [`3a786d0e1ce73f1bbea62ffdf55904acf2996222ea09106fef0e42800cceb930`](https://stellar.expert/explorer/testnet/tx/3a786d0e1ce73f1bbea62ffdf55904acf2996222ea09106fef0e42800cceb930) |
| Proof | [`d8dd5ebbedfde61dfaa04e8190d5978aaea677d30bba1ed53e5ecdd91037471a`](https://stellar.expert/explorer/testnet/tx/d8dd5ebbedfde61dfaa04e8190d5978aaea677d30bba1ed53e5ecdd91037471a) |
| Approve | [`93dada2baf3e7e0ae8cbb6147265eedc2fd417f45ad815592ad2a0816a8cef7f`](https://stellar.expert/explorer/testnet/tx/93dada2baf3e7e0ae8cbb6147265eedc2fd417f45ad815592ad2a0816a8cef7f) |
| Release | [`8018a515b460bed3e17ef24bf5ee1bb63a97c159d9a35362438de67124e81455`](https://stellar.expert/explorer/testnet/tx/8018a515b460bed3e17ef24bf5ee1bb63a97c159d9a35362438de67124e81455) |

### Multi-release escrow (2 milestones x $1 USDC = $2 USDC, both disbursed)

Contract: [`CCWHJA74GMNEFQZT3VXLZ5NCMRKQPLZC2PZAJVL6WQKB4RAABHCTC4C2`](https://stellar.expert/explorer/testnet/contract/CCWHJA74GMNEFQZT3VXLZ5NCMRKQPLZC2PZAJVL6WQKB4RAABHCTC4C2)

| Step | Transaction |
| --- | --- |
| Deploy | [`6b40bb601591c7a2f70ee95dc0dcc637faa1925c563024d4f296bc602d16a1f1`](https://stellar.expert/explorer/testnet/tx/6b40bb601591c7a2f70ee95dc0dcc637faa1925c563024d4f296bc602d16a1f1) |
| Fund ($2) | [`38d7d126153ef28cde66a9fa8846cb7fd05d4a9cea591ca2aa2ba46ad85b4ef6`](https://stellar.expert/explorer/testnet/tx/38d7d126153ef28cde66a9fa8846cb7fd05d4a9cea591ca2aa2ba46ad85b4ef6) |
| Milestone 0, Proof | [`a7f51aa25755acbf5eb09d2072921e47125ada55dcd912525d7eea04d3cfccb7`](https://stellar.expert/explorer/testnet/tx/a7f51aa25755acbf5eb09d2072921e47125ada55dcd912525d7eea04d3cfccb7) |
| Milestone 0, Approve | [`88cd52187d2763139965e0a5429e564f5b2e36e4fc3a8c4b1baeed8dd9d37526`](https://stellar.expert/explorer/testnet/tx/88cd52187d2763139965e0a5429e564f5b2e36e4fc3a8c4b1baeed8dd9d37526) |
| Milestone 0, Release | [`2216ec234376f8b3b0b8d44a7251f642bf8d89431ebea97b36f7dde73e8276f8`](https://stellar.expert/explorer/testnet/tx/2216ec234376f8b3b0b8d44a7251f642bf8d89431ebea97b36f7dde73e8276f8) |
| Milestone 1, Proof | [`d6c95a385f14ec3e4e5c6c57daf85d43ab9adf8950edea54b20469bc5c88c373`](https://stellar.expert/explorer/testnet/tx/d6c95a385f14ec3e4e5c6c57daf85d43ab9adf8950edea54b20469bc5c88c373) |
| Milestone 1, Approve | [`9be7c9dd8264fa0066535141d2f78b9b184160517c4f22110ba07bf0969bf9f9`](https://stellar.expert/explorer/testnet/tx/9be7c9dd8264fa0066535141d2f78b9b184160517c4f22110ba07bf0969bf9f9) |
| Milestone 1, Release | [`1b58cfab6101f9988a75783a8503bb2fa25a0fc6099ca566e8291306381359e6`](https://stellar.expert/explorer/testnet/tx/1b58cfab6101f9988a75783a8503bb2fa25a0fc6099ca566e8291306381359e6) |

### Reflector oracle (official testnet contracts, 14 decimals)

Waytern reads both contracts through Soroban RPC simulation (`lastprice`). The fiat contract feeds local-currency budgeting for `EUR`, `BRL`, `MXN`, `GBP`, and `CAD` into `USDC`. Each currency is optional: if one does not answer, it is left out and the rest keep working.

| Feed | Contract |
| --- | --- |
| External CEX/DEX (`XLM/USD`) | [`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |
| Fiat FX (`EUR`, `BRL`, `MXN`, `GBP`, `CAD` quoted in USD) | [`CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W`](https://stellar.expert/explorer/testnet/contract/CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W) |

## Tech stack

- **App**: Next.js 15 (App Router), React 19, TypeScript, plain CSS
- **3D**: Three.js (sponsor surfaces and the tern flight hero), Framer Motion
- **Wallets**: Stellar Wallets Kit (Freighter and others)
- **Database**: Postgres on Neon, Drizzle ORM and migrations
- **Escrow**: Trustless Work API (single-release and multi-release Soroban escrows)
- **Oracle**: Reflector (XLM/USD and EUR/USD)
- **Network**: Stellar Testnet through Horizon and Soroban RPC, USDC
- **Tests**: Vitest
- **Hosting**: Vercel

## Run it locally

Requirements: Node 22+, pnpm 10, Postgres 16.

```bash
pnpm install
cp .env.example .env        # then fill in the values below
pnpm db:migrate
pnpm dev                    # http://localhost:3000
```

Optional: `pnpm db:seed` inserts one labeled example campaign (testnet only).

### Environment variables

Never commit `.env` or a real key. The server only builds unsigned transactions. It never signs and never holds funds.

| Variable | Required | What it is |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Postgres connection string (Neon or local) |
| `TRUSTLESS_WORK_API_KEY` | Yes, to fund escrows | Trustless Work API key. Secret. Without it, sponsoring stays closed |
| `PLATFORM_ADDRESS` | Yes | Public Stellar key of the platform. Also the default dispute resolver |
| `DISPUTE_RESOLVER_ADDRESS` | No | Public key of the `disputeResolver`, if different from the platform |
| `STELLAR_NETWORK` | No | `testnet` (default) or `mainnet` |
| `PLATFORM_FEE_PERCENT` | No | Platform fee. Default `0` |
| `RESERVATION_TTL_SECONDS` | No | How long a reservation holds a spot. Default `900` |
| `TRUSTLESS_MILESTONE_INDEX` | No | Milestone index for single-release. Default `0` |
| `STELLAR_RPC_URL`, `STELLAR_HORIZON_URL`, `STELLAR_EXPLORER_URL`, `STELLAR_USDC_ISSUER`, `STELLAR_USDC_CONTRACT_ID`, `TRUSTLESS_WORK_API_URL` | No | Overrides. Defaults follow `STELLAR_NETWORK` |

See `.env.example` for the full list.

### Tests

```bash
pnpm typecheck
pnpm test        # 149 passing Vitest tests
pnpm build
```

`pnpm test` needs Postgres and uses `TEST_DATABASE_URL`, or `postgres://waytern:waytern@127.0.0.1:5432/waytern_test` by default.

## Security

This code is not audited. Waytern does not custody funds and does not promise refunds beyond what a dispute resolver decides. The server never signs a user transaction and never stores a wallet secret.

## Team

- Emilio Alfaro
- Sebastián Ceciliano
- Tamara Ortega
