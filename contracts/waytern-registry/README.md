# waytern-registry

A small Soroban contract that gives Waytern an on-chain **sponsorship proof**, **evidence attestation** and **creator and sponsor reputation** layer. It complements the Trustless Work escrows that hold the USDC on Stellar Mainnet.

**It never custodies funds.** It holds no USDC, has no token calls, and moves nothing. An authorized recorder writes a receipt after an escrow settles, and anyone can read it back or check an evidence hash.

## Architecture

```mermaid
flowchart LR
  TW["Trustless Work escrow<br/>holds and releases USDC"] --> S["Settlement on Stellar"]
  S --> B["Waytern backend or relayer<br/>(authorized recorder)"]
  B -->|"record_receipt / record_dispute"| R["waytern-registry"]
  R --> E["Events: receipt_recorded, dispute_recorded"]
  A["Anyone"] -->|"get_receipt, verify_evidence, stats"| R
  ADM["Admin"] -->|"recorders, pause, rotation"| R
```

- **Access control.** One admin. The admin can authorize or revoke recorders, pause the contract and hand the role to another address. Recording needs the caller's signature, and the caller must be the admin or an authorized recorder.
- **Immutable receipts.** A receipt id can be used once. A duplicate is rejected and the stored receipt is never overwritten.
- **Reputation.** Per-address `CreatorStats` and `SponsorStats` update with checked arithmetic. An overflow is refused and changes nothing.
- **Pause.** While paused, every write fails (including the admin's receipts) and every read keeps working. Admin calls (recorders, rotation, unpause) stay available.
- **Storage.** Config is in instance storage. Receipts and stats are persistent entries and their TTL is extended on every write and read.

## Methods

| Method | Who | What it does |
| --- | --- | --- |
| `initialize(admin)` | admin, once | Sets the admin. A second call fails with `AlreadyInitialized`. |
| `set_admin(new_admin)` | admin | Rotates the admin. |
| `set_recorder(recorder, allowed)` | admin | Authorizes or revokes a recorder. |
| `set_paused(paused)` | admin | Emergency pause for writes. |
| `record_receipt(caller, receipt_id, campaign_slug, spot_id, creator, sponsor, escrow_contract, amount_usdc, evidence_hash)` | admin or recorder | Stores a `Released` receipt, adds 1 to `completed_milestones` and the amount to `total_usdc_earned` for the creator, adds 1 to `sponsored_milestones` and the amount to `total_usdc_sponsored` for the sponsor, emits `receipt_recorded`. |
| `record_dispute(caller, receipt_id, campaign_slug, spot_id, creator, sponsor, escrow_contract, amount_usdc, evidence_hash, refunded_to_sponsor)` | admin or recorder | Stores a `DisputedRefunded` or `DisputedReleased` receipt, adds 1 to `disputed_milestones` for both parties, adds the amount to the sponsor's `total_usdc_refunded` when refunded, emits `dispute_recorded`. |
| `verify_evidence(receipt_id, expected_hash)` | anyone | `true` only if the receipt exists and its evidence hash matches. |
| `get_receipt(receipt_id)` | anyone | The receipt, or `None`. |
| `get_creator_stats(creator)` | anyone | Stats, zeroed for a new address. |
| `get_sponsor_stats(sponsor)` | anyone | Stats, zeroed for a new address. |
| `total_receipts()` | anyone | Receipts and disputes recorded so far. |
| `is_paused()`, `admin()`, `is_recorder(addr)` | anyone | Current configuration. |

Writes validate: not paused, `amount_usdc > 0`, `creator != sponsor`, non-empty `campaign_slug` and `spot_id` of at most 128 bytes, and an unused `receipt_id`. Amounts are USDC stroops (7 decimals). `evidence_hash` is the SHA-256 of the evidence the creator submitted.

### Errors

`AlreadyInitialized` (1), `NotInitialized` (2), `Unauthorized` (3), `Paused` (4), `InvalidAmount` (5), `SameParty` (6), `EmptyField` (7), `DuplicateReceipt` (8), `Overflow` (9), `FieldTooLong` (10). Codes are stable.

### Events

`receipt_recorded`, `dispute_recorded`, `admin_changed`, `recorder_set` and `paused_set`, written with `#[contractevent]`. The first two carry the receipt id and the creator as topics.

## Test

```bash
cargo test --manifest-path contracts/waytern-registry/Cargo.toml
```

The suite has 62 unit tests: initialization, admin rotation, recorder authorization and revocation, pause, receipts, disputes, validation, evidence verification, aggregation, overflow protection, events and the receipt counter. CI also runs `cargo fmt --check` and `cargo clippy -- -D warnings` (`.github/workflows/soroban.yml`).

## Build and deploy

Requires Rust with the `wasm32v1-none` target and [stellar-cli](https://developers.stellar.org/docs/tools/cli) v30 or later.

```bash
cd contracts/waytern-registry
stellar contract build            # target/wasm32v1-none/release/waytern_registry.wasm

stellar contract deploy \
  --wasm target/wasm32v1-none/release/waytern_registry.wasm \
  --source <your-key-alias> \
  --network testnet               # use mainnet only after review

stellar contract invoke --id <CONTRACT_ID> --source <your-key-alias> --network testnet \
  -- initialize --admin <ADMIN_PUBLIC_KEY>

stellar contract invoke --id <CONTRACT_ID> --source <admin-key-alias> --network testnet \
  -- set_recorder --recorder <BACKEND_PUBLIC_KEY> --allowed true
```

Keep the admin key offline and give the backend a recorder key that can be revoked.


## Mainnet deployment

`waytern-registry` is deployed on Stellar Mainnet at [`CBHWVXPDAVVGGKWR76XZIHXFEXU7G2BQNIMI6555NHFNKCW2SQNAUSYD`](https://stellar.expert/explorer/public/contract/CBHWVXPDAVVGGKWR76XZIHXFEXU7G2BQNIMI6555NHFNKCW2SQNAUSYD). The admin is `GBT2N6KBNT5O2VLTON2HGBC275XN6SH4UYEM62WD6JJ5GTLWWOHP37R2`. It has no external audit yet, so treat it as unaudited.

| Item | Value |
| --- | --- |
| Optimized WASM | 25,423 bytes, SHA-256 `9f16ed6d64cd3bd408db34821edcf2cf5230b22fde0a4f92a7a045e80325e5af` |
| Deploy transaction | [`7dffeb4a7248a400a6ee18175dbeade5ec23922b40a23100f6b4fc0d2f15da1a`](https://stellar.expert/explorer/public/tx/7dffeb4a7248a400a6ee18175dbeade5ec23922b40a23100f6b4fc0d2f15da1a) |
| Receipt 1 (Spot 01, $1 USDC, `Released`) | [`d61d732b8f31034df041693938f62b0f5272310039904340a53893b4a78b9624`](https://stellar.expert/explorer/public/tx/d61d732b8f31034df041693938f62b0f5272310039904340a53893b4a78b9624) |
| Receipt 2 (Spot 02, $2 USDC, `DisputedRefunded`) | [`196ddf1925161ffa46e4de5c7297a9a2c0482edb243b16df02f3d0d0959fde37`](https://stellar.expert/explorer/public/tx/196ddf1925161ffa46e4de5c7297a9a2c0482edb243b16df02f3d0d0959fde37) |
