[![CI](https://github.com/WayTern-Labs/waytern/actions/workflows/ci.yml/badge.svg)](https://github.com/WayTern-Labs/waytern/actions/workflows/ci.yml)

<p align="center">
  <img src="docs/banner.png" alt="Waytern" width="100%" />
</p>

<p align="center">
  <b>The interactive 3D sponsorship marketplace for creators, teams, and events on Stellar Mainnet.</b>
</p>

<p align="center">
  <img alt="Network: Stellar Mainnet (USDC)" src="https://img.shields.io/badge/Stellar%20Mainnet-USDC-303880?style=for-the-badge&logo=stellar&logoColor=white" />
  <img alt="Tests: 243 passing" src="https://img.shields.io/badge/tests-243%20passing-FD7118?style=for-the-badge" />
  <img alt="Languages: EN and ES" src="https://img.shields.io/badge/i18n-EN%20%7C%20ES-0A1047?style=for-the-badge" />
</p>

**Sponsor real creators, teams, and events in 3D, with USDC released on Stellar Mainnet only when proof is verified.**

Waytern is an interactive 3D sponsorship marketplace. A sponsor picks a spot on a laptop, a suitcase, a t-shirt, a jacket, a banner or a lanyard and pays in **Circle USDC**. The money waits in a non-custodial Trustless Work escrow on **Stellar Mainnet** and is released to the creator only after the sponsor approves the proof. Waytern never holds the funds. Try it: [live app](https://demo-waytern.vercel.app/) · [Mainnet proof](https://demo-waytern.vercel.app/proof) · [`waytern-registry` on Stellar Expert](https://stellar.expert/explorer/public/contract/CBHWVXPDAVVGGKWR76XZIHXFEXU7G2BQNIMI6555NHFNKCW2SQNAUSYD).

Built for **Build Your Bridge** and **Stellar Hacks: Full Orbit**. Alternate app URL: https://waytern-preview.vercel.app. See also [ARCHITECTURE.md](ARCHITECTURE.md) and [SECURITY.md](SECURITY.md).

## The Problem

Creators, teams and events ask for sponsorship through informal payment links. Viral threads selling space on a laptop, a suitcase or a hoodie are the clearest example (one of them reached 10.4M views on X). The sponsor pays up front with no verifiable proof of delivery, and if something goes wrong there is no escrow and no transparent refund.

## Who It Is For

- **Creators, students, teams, athletes and event organizers** who fund a real goal by selling physical or visual spots.
- **Brands and communities** that want sponsorship they can measure and that stays protected until proof is approved.

The app is bilingual (EN and ES) and lets creators budget in local currency (`EUR`, `BRL`, `MXN`, `GBP`, `CAD`), always settled in `USDC`.

## The Solution

An interactive 3D marketplace (laptop, suitcase, t-shirt, jacket, banner, lanyard) backed by non-custodial **Trustless Work** escrows on Stellar Mainnet. **Reflector** oracles (CEX/DEX and Fiat FX, with a TWAP guard) price local currencies, disputes resolve on chain, and creator and sponsor reputation is verifiable through our own Soroban contract, [`waytern-registry`](contracts/waytern-registry/README.md).

## Business Model

Waytern takes a **1.0%** fee and the Trustless Work protocol takes **0.3%**, so **1.3%** in total on each completed release. Both are collected on chain at release, and Waytern never holds the funds. This split was proven on Mainnet: a release of `$1.00 USDC` paid `$0.987` to the creator, `$0.010` to Waytern and `$0.003` to Trustless Work.

## Verify on Stellar Mainnet in 2 Minutes

Everything below is real and public. Open each link in Stellar Expert. The same list lives in the app at [`/proof`](https://demo-waytern.vercel.app/proof), in English and Spanish.

1. **Full release lifecycle, with the 1% + 0.3% fee split.** Contract [`CCRQROZXK624B3BNX6TU7TXIIKH2LZTHT4UNYMPM3J66Y4QIMORDXXAS`](https://stellar.expert/explorer/public/contract/CCRQROZXK624B3BNX6TU7TXIIKH2LZTHT4UNYMPM3J66Y4QIMORDXXAS), release transaction [`d2f16a67...cae30c0`](https://stellar.expert/explorer/public/tx/d2f16a676ec237f063628d2724cc5ce7f23033a6f6e1434c352c74175cae30c0).
2. **On-chain dispute resolution (refund to the sponsor).** Contract [`CCSU2V3C7HKYUMTU7JANECQ6HPWDWGMJVA6IMY2Y44D5AIXO66KQ46WA`](https://stellar.expert/explorer/public/contract/CCSU2V3C7HKYUMTU7JANECQ6HPWDWGMJVA6IMY2Y44D5AIXO66KQ46WA), resolution transaction [`17b39a2c...d470e3f7`](https://stellar.expert/explorer/public/tx/17b39a2c64c70bc7abf8850c5035015fc8795693d79d0d8d36da5f62d470e3f7).
3. **Circle USDC (SAC).** [`CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75`](https://stellar.expert/explorer/public/contract/CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75).
4. **Reflector Mainnet oracles.** External CEX/DEX [`CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN`](https://stellar.expert/explorer/public/contract/CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN) and Fiat FX [`CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC`](https://stellar.expert/explorer/public/contract/CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC).
5. **`waytern-registry` on Mainnet (on-chain receipts and reputation).** Contract [`CBHWVXPDAVVGGKWR76XZIHXFEXU7G2BQNIMI6555NHFNKCW2SQNAUSYD`](https://stellar.expert/explorer/public/contract/CBHWVXPDAVVGGKWR76XZIHXFEXU7G2BQNIMI6555NHFNKCW2SQNAUSYD), deploy transaction [`7dffeb4a...2f15da1a`](https://stellar.expert/explorer/public/tx/7dffeb4a7248a400a6ee18175dbeade5ec23922b40a23100f6b4fc0d2f15da1a), receipt 1 (Spot 01, 1 USDC, Released) [`d61d732b...a78b9624`](https://stellar.expert/explorer/public/tx/d61d732b8f31034df041693938f62b0f5272310039904340a53893b4a78b9624), receipt 2 (Spot 02, 2 USDC, DisputedRefunded) [`196ddf19...959fde37`](https://stellar.expert/explorer/public/tx/196ddf1925161ffa46e4de5c7297a9a2c0482edb243b16df02f3d0d0959fde37).

Fees on every release: a **1% platform fee** and a **0.3% Trustless Work protocol fee**. The software is unaudited, so use small amounts.

## Run it locally

Requirements: Node 22+, pnpm 10, Postgres 16 (or `docker compose up -d postgres`).

```bash
pnpm install --frozen-lockfile
cp .env.example .env     # defaults to Testnet. Fill PLATFORM_ADDRESS (a public key) at least
pnpm db:migrate
pnpm dev                 # http://localhost:3000
```

Check your work with the same three commands CI runs:

```bash
pnpm typecheck && pnpm test && pnpm build
```

Environment variables are listed [below](#environment-variables).

## What Waytern is

Waytern lets anyone back a person or a project and see exactly where the money goes.

A creator publishes a campaign and splits what they need into **spots**: a flight, a ticket, a piece of equipment, a stage of a project. Each spot has a USDC price and a clear condition for release. A sponsor picks a spot, pays in USDC, and the money is held in a Soroban escrow on Stellar through Trustless Work. It is released to the creator only after the sponsor approves the proof of delivery. Waytern never holds the funds and never signs for anyone. Every step is a transaction you can open on Stellar Expert.

### Campaign categories

Every campaign is either **Individual** (a person funds a concrete goal) or **Community** (a group funds a project with checkpoints). Each category brings its own fields and suggested milestones.

- **Individual**: Travel to event, Education, Equipment, Founder project, and Other.
- **Community**: Impact project, Community organization, Education program, Environment, and Other.

Creators who do not find a fitting category can pick **Other** (`Otros` in Spanish) under either type and still get suggested milestones.

### Photoreal sponsor surfaces

A sponsor can see what their support looks like before paying. Waytern shows a studio photo of a **laptop**, **suitcase**, **t-shirt**, **jacket**, **banner**, or **lanyard**, with each spot as a sticker or patch on the printable area. Pick an open place on the object and the live logo preview lands on it. Creators can edit the layout, duplicate identical spots, and the saved arrangement appears on the public campaign page.

### Local-currency budgeting (Reflector Fiat FX)

On `/campaigns/new`, creators can budget in the money they actually think in. Next to each spot price there is a currency selector: **USDC, EUR, BRL, MXN, GBP, or CAD**. Type `250` in EUR and Waytern converts it live to USDC with the **Reflector Fiat FX oracle** on Stellar ([`CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC`](https://stellar.expert/explorer/public/contract/CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC) on Mainnet), read through a Soroban RPC simulation so nothing is signed or paid. Each conversion is stored with the campaign as an auditable FX snapshot (currency, rate, time). The form shows the result as `≈ $267.78 USDC · Reflector FX on-chain` and submits that USDC amount. The escrow always settles in USDC, and the database only ever stores USDC. If a rate is not available, the form falls back to USDC and never blocks campaign creation.

### Interactive 3D tern flight hero

The landing page opens with a scroll-driven flight. A sculpted 3D **Waytern tern** glides along a 3D spline while a third-person chase camera follows it through volumetric clouds, with a luminous contrail, a sky that moves from deep blue to a sunrise, and soft film grain. Three beats tell the story as you scroll: the invitation, real cases from public posts, then Waytern as the hub with three short steps. It is built with **Three.js** and **Framer Motion**, runs on phones with a lighter cloud and resolution budget, pauses when off screen, and falls back to a static layout when reduced motion is on or WebGL is not available.

### Image uploads and share previews

Profile photos, campaign covers and sponsor logos can be uploaded from a file picker, drag and drop, or a phone camera and gallery. Images (PNG, JPEG, WebP, GIF; SVG is rejected) are resized and compressed in the browser and stored as small data URLs, and an `https` link is still accepted. Every campaign page `/c/[slug]` also generates a branded Open Graph and X card with the title, category, goal, progress and open spots, and the root URL uses the official Waytern banner.

### Live XLM equivalent

Sponsors also see an up to date XLM equivalent next to a USDC amount, read from the Reflector external CEX/DEX oracle (XLM/USD). Waytern averages the latest samples into a **1 hour TWAP** and flags a price as stale when it is older than 15 minutes or moved more than 2% from that average.

### English and Spanish

The whole app, including errors from the server, is available in **English and Spanish**, with a language switch in the header.

## How it works

1. **Create a campaign.** The creator sets the goal, the deadline, the release condition, and the spots.
2. **Share the public page.** It shows progress, what each spot covers, and activity read only from verified transactions.
3. **Reserve a spot.** A reservation locks the spot, so two sponsors cannot pay for the same one.
4. **Deploy and fund the escrow.** The sponsor reviews the amount, network, and destination, then signs in their wallet.
5. **Proof, approval, release.** The creator submits proof. The sponsor approves and releases. A spot shows **Disbursed** only after the server has read the transaction on Stellar and checked the recipient and the amount.
6. **Disputes.** The sponsor can open a dispute while the funds are in escrow. The `disputeResolver` wallet can then refund 100% to the sponsor or release 100% to the creator, straight from the app. An internal backoffice at `/admin/disputes` (protected by `ADMIN_DISPUTES_SECRET`) lists open and resolved disputes.

### Fees

Two fees are taken from the amount of each release, and both are visible on chain: a **1% Waytern platform fee** and a **0.3% Trustless Work protocol fee**. Releasing 100 USDC pays 98.70 USDC to the creator, 1.00 USDC to Waytern and 0.30 USDC to Trustless Work. Waytern never holds the funds.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser"]
    UI["Next.js App Router"]
    V3D["Studio surface preview"]
    W["Stellar Wallets Kit / Freighter"]
  end

  API["API Routes"]
  DB[("Neon Postgres<br/>Drizzle ORM")]
  TW["Trustless Work Escrow API<br/>single-release and multi-release<br/>Soroban escrows"]
  RF["Reflector Oracle<br/>XLM/USD and EUR/USD feeds"]

  subgraph Stellar["Stellar Mainnet"]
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
  participant C as Stellar Mainnet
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

## Mainnet reference

| Item | Value |
| --- | --- |
| Network | Stellar Mainnet (`Public Global Stellar Network ; September 2015`) |
| Circle USDC issuer | [`GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN`](https://stellar.expert/explorer/public/asset/USDC-GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN) |
| Circle USDC contract (SAC) | [`CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75`](https://stellar.expert/explorer/public/contract/CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75) |
| Reflector external CEX/DEX (`XLM/USD`) | [`CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN`](https://stellar.expert/explorer/public/contract/CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN) |
| Reflector Fiat FX (`EUR`, `BRL`, `MXN`, `GBP`, `CAD`) | [`CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC`](https://stellar.expert/explorer/public/contract/CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC) |
| `waytern-registry` (sponsorship receipts and reputation) | [`CBHWVXPDAVVGGKWR76XZIHXFEXU7G2BQNIMI6555NHFNKCW2SQNAUSYD`](https://stellar.expert/explorer/public/contract/CBHWVXPDAVVGGKWR76XZIHXFEXU7G2BQNIMI6555NHFNKCW2SQNAUSYD) |
| Trustless Work API | `https://api.trustlesswork.com` |
| Fees | 1% Waytern platform fee + 0.3% Trustless Work protocol fee |

## Verified Mainnet Transactions

Real escrows run on Stellar Mainnet with Waytern and Trustless Work. Open any link in Stellar Expert to check it yourself.

### Full escrow lifecycle

Deploy, fund, evidence, approve and release, with the 1% Waytern fee and the 0.3% Trustless Work fee taken on release.

- Contract: [`CCRQROZXK624B3BNX6TU7TXIIKH2LZTHT4UNYMPM3J66Y4QIMORDXXAS`](https://stellar.expert/explorer/public/contract/CCRQROZXK624B3BNX6TU7TXIIKH2LZTHT4UNYMPM3J66Y4QIMORDXXAS)
- Release transaction: [`d2f16a676ec237f063628d2724cc5ce7f23033a6f6e1434c352c74175cae30c0`](https://stellar.expert/explorer/public/tx/d2f16a676ec237f063628d2724cc5ce7f23033a6f6e1434c352c74175cae30c0)

### On-chain dispute lifecycle

A dispute is opened and the resolver refunds the sponsor.

- Contract: [`CCSU2V3C7HKYUMTU7JANECQ6HPWDWGMJVA6IMY2Y44D5AIXO66KQ46WA`](https://stellar.expert/explorer/public/contract/CCSU2V3C7HKYUMTU7JANECQ6HPWDWGMJVA6IMY2Y44D5AIXO66KQ46WA)
- Resolution transaction: [`17b39a2c64c70bc7abf8850c5035015fc8795693d79d0d8d36da5f62d470e3f7`](https://stellar.expert/explorer/public/tx/17b39a2c64c70bc7abf8850c5035015fc8795693d79d0d8d36da5f62d470e3f7)

### On-chain registry (`waytern-registry`)

The registry contract is deployed on Mainnet and holds two receipts: a normal release and a dispute refunded to the sponsor.

- Contract: [`CBHWVXPDAVVGGKWR76XZIHXFEXU7G2BQNIMI6555NHFNKCW2SQNAUSYD`](https://stellar.expert/explorer/public/contract/CBHWVXPDAVVGGKWR76XZIHXFEXU7G2BQNIMI6555NHFNKCW2SQNAUSYD)
- Deploy transaction: [`7dffeb4a7248a400a6ee18175dbeade5ec23922b40a23100f6b4fc0d2f15da1a`](https://stellar.expert/explorer/public/tx/7dffeb4a7248a400a6ee18175dbeade5ec23922b40a23100f6b4fc0d2f15da1a)
- Receipt 1 (Spot 01, $1 USDC, `Released`): [`d61d732b8f31034df041693938f62b0f5272310039904340a53893b4a78b9624`](https://stellar.expert/explorer/public/tx/d61d732b8f31034df041693938f62b0f5272310039904340a53893b4a78b9624)
- Receipt 2 (Spot 02, $2 USDC, `DisputedRefunded`): [`196ddf1925161ffa46e4de5c7297a9a2c0482edb243b16df02f3d0d0959fde37`](https://stellar.expert/explorer/public/tx/196ddf1925161ffa46e4de5c7297a9a2c0482edb243b16df02f3d0d0959fde37)

## Verified Stellar Testnet proof (development)

These escrows were created with Waytern and Trustless Work on Stellar Testnet during development. Open any value in Stellar Expert to check it yourself.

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

### Reflector oracle (14 decimals)

Mainnet contracts are listed in the Mainnet reference above. Testnet contracts below are used for local development and previews. Waytern reads both contracts through Soroban RPC simulation (`lastprice`). The fiat contract feeds local-currency budgeting for `EUR`, `BRL`, `MXN`, `GBP`, and `CAD` into `USDC`. Each currency is optional: if one does not answer, it is left out and the rest keep working.

| Feed | Contract |
| --- | --- |
| External CEX/DEX (`XLM/USD`) | [`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |
| Fiat FX (`EUR`, `BRL`, `MXN`, `GBP`, `CAD` quoted in USD) | [`CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W`](https://stellar.expert/explorer/testnet/contract/CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W) |

## Soroban contract: `waytern-registry`

[`contracts/waytern-registry`](contracts/waytern-registry) is a small Soroban contract for on-chain sponsorship receipts, evidence hash attestation and creator and sponsor reputation. It complements the Trustless Work escrows and never custodies USDC. It comes with 62 Rust unit tests and its own CI job. When `WAYTERN_REGISTRY_CONTRACT_ID` is set, the app reads it to show **On-Chain Badges** (Verified Creator, Zero Disputes, Proven Track Record, Verified Sponsor, Community Backer) on profiles, campaign creator cards and `/proof`.

```bash
cargo test --manifest-path contracts/waytern-registry/Cargo.toml
```

**Deployed on Stellar Mainnet:** [`CBHWVXPDAVVGGKWR76XZIHXFEXU7G2BQNIMI6555NHFNKCW2SQNAUSYD`](https://stellar.expert/explorer/public/contract/CBHWVXPDAVVGGKWR76XZIHXFEXU7G2BQNIMI6555NHFNKCW2SQNAUSYD)

| Item | Value |
| --- | --- |
| Optimized WASM | 25,423 bytes, SHA-256 `9f16ed6d64cd3bd408db34821edcf2cf5230b22fde0a4f92a7a045e80325e5af` |
| Deploy transaction | [`7dffeb4a7248a400a6ee18175dbeade5ec23922b40a23100f6b4fc0d2f15da1a`](https://stellar.expert/explorer/public/tx/7dffeb4a7248a400a6ee18175dbeade5ec23922b40a23100f6b4fc0d2f15da1a) |
| Receipt 1 (Spot 01, $1 USDC, `Released`) | [`d61d732b8f31034df041693938f62b0f5272310039904340a53893b4a78b9624`](https://stellar.expert/explorer/public/tx/d61d732b8f31034df041693938f62b0f5272310039904340a53893b4a78b9624) |
| Receipt 2 (Spot 02, $2 USDC, `DisputedRefunded`) | [`196ddf1925161ffa46e4de5c7297a9a2c0482edb243b16df02f3d0d0959fde37`](https://stellar.expert/explorer/public/tx/196ddf1925161ffa46e4de5c7297a9a2c0482edb243b16df02f3d0d0959fde37) |

See its [README](contracts/waytern-registry/README.md) for the methods and for how to build and deploy it with `stellar contract build` and `stellar contract deploy`.

## Tech stack

- **App**: Next.js 15 (App Router), React 19, TypeScript, plain CSS
- **3D**: Three.js (sponsor surfaces and the tern flight hero), Framer Motion
- **Wallets**: Stellar Wallets Kit (Freighter and others)
- **Database**: Postgres on Neon, Drizzle ORM and migrations
- **Escrow**: Trustless Work API (single-release and multi-release Soroban escrows)
- **Oracle**: Reflector (XLM/USD and fiat FX, 1 hour TWAP with a stale-price guard)
- **Network**: Stellar Mainnet in production (Testnet for development and previews) through Horizon and Soroban RPC, Circle USDC
- **Tests**: Vitest
- **Hosting**: Vercel

## Local setup details

Local development defaults to **Testnet** (`STELLAR_NETWORK=testnet`) with test USDC. Optional: `pnpm db:seed` inserts one labeled example campaign (testnet only).

### Environment variables

Never commit `.env` or a real key. The server only builds unsigned transactions. It never signs and never holds funds.

Set these in the Vercel project settings (or your `.env` locally). Values below describe what each one is; never put a real value in the repository.

| Variable | Required | What it is |
| --- | --- | --- |
| `STELLAR_NETWORK` | Yes in production | `mainnet` for production. `testnet` (default) for local development and previews |
| `DATABASE_URL` | Yes | Postgres connection string (Neon or local) |
| `TRUSTLESS_WORK_API_KEY` | Yes, to fund escrows | Trustless Work API key. Secret. A Mainnet key talks to `https://api.trustlesswork.com`. Without it, sponsoring stays closed |
| `PLATFORM_ADDRESS` | Yes | Public Stellar key of the platform. Receives the platform fee and is the default dispute resolver |
| `PLATFORM_FEE_PERCENT` | No | Waytern platform fee in percent. `1` in production. Default `0` |
| `OWNERSHIP_CHALLENGE_SECRET` | Yes on Mainnet | Secret that signs the wallet ownership challenge. At least 32 characters on Mainnet |
| `WAYTERN_REGISTRY_CONTRACT_ID` | No | Deployed `waytern-registry` contract. Shows on-chain badges on profiles and `/proof`. `NEXT_PUBLIC_WAYTERN_REGISTRY_CONTRACT_ID` is accepted too. Unset hides them |
| `WAYTERN_REGISTRY_RECORDER_SECRET` | No | Secret. A dedicated recorder key authorized in the registry. With it, each release and resolved dispute is also recorded on chain, best effort and never blocking |
| `ADMIN_DISPUTES_SECRET` | Only for `/admin/disputes` | Secret that unlocks the internal disputes backoffice. If unset, the backoffice stays closed |
| `DISPUTE_RESOLVER_ADDRESS` | No | Public key of the `disputeResolver`, if different from the platform |
| `RESERVATION_TTL_SECONDS` | No | How long a reservation holds a spot. Default `900` |
| `TRUSTLESS_MILESTONE_INDEX` | No | Milestone index for single-release. Default `0` |
| `STELLAR_RPC_URL`, `STELLAR_HORIZON_URL`, `STELLAR_EXPLORER_URL`, `STELLAR_USDC_ISSUER`, `STELLAR_USDC_CONTRACT_ID`, `TRUSTLESS_WORK_API_URL` | No | Overrides. Defaults follow `STELLAR_NETWORK` |

See `.env.example` for the full list.

### Tests

```bash
pnpm typecheck
pnpm test        # 243 passing Vitest tests
pnpm build
```

`pnpm test` needs Postgres and uses `TEST_DATABASE_URL`, or `postgres://waytern:waytern@127.0.0.1:5432/waytern_test` by default.

## Security

See [SECURITY.md](SECURITY.md) for the pre-mainnet checklist and how to report a vulnerability. This code is not audited. Waytern does not custody funds and does not promise refunds beyond what a dispute resolver decides. The server never signs a user transaction and never stores a wallet secret.

## Team

- Emilio Alfaro
- Sebastián Ceciliano
- Tamara Ortega
