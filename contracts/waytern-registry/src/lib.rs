//! `waytern-registry`: an on-chain sponsorship proof, evidence attestation and reputation layer.
//!
//! It complements Trustless Work escrows on Stellar Mainnet. It never holds, receives or moves USDC:
//! an authorized recorder writes a receipt after an escrow settles, and anyone can read it back.
#![no_std]

mod errors;
mod events;
mod types;

#[cfg(test)]
mod test;

use soroban_sdk::{contract, contractimpl, Address, BytesN, Env, String};

pub use errors::Error;
pub use types::{CreatorStats, DataKey, ReceiptStatus, SponsorStats, SponsorshipReceipt};

use events::{AdminChanged, DisputeRecorded, PausedSet, ReceiptRecorded, RecorderSet};
use types::{MAX_FIELD_LEN, TTL_EXTEND_TO, TTL_THRESHOLD};

#[contract]
pub struct WayternRegistry;

#[contractimpl]
impl WayternRegistry {
    /// One-time setup. Rejects a second call, whoever makes it.
    pub fn initialize(env: Env, admin: Address) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(Error::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Paused, &false);
        env.storage().instance().set(&DataKey::TotalReceipts, &0u64);
        bump_instance(&env);
        Ok(())
    }

    /// Hand the admin role to another address. The current admin must sign.
    pub fn set_admin(env: Env, new_admin: Address) -> Result<(), Error> {
        let old_admin = require_admin(&env)?;
        env.storage().instance().set(&DataKey::Admin, &new_admin);
        AdminChanged {
            old_admin,
            new_admin,
        }
        .publish(&env);
        Ok(())
    }

    /// Allow or revoke a backend or relayer that may write receipts.
    pub fn set_recorder(env: Env, recorder: Address, allowed: bool) -> Result<(), Error> {
        require_admin(&env)?;
        let key = DataKey::Recorder(recorder.clone());
        if allowed {
            env.storage().persistent().set(&key, &true);
            env.storage()
                .persistent()
                .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
        } else {
            env.storage().persistent().remove(&key);
        }
        RecorderSet { recorder, allowed }.publish(&env);
        Ok(())
    }

    /// Emergency switch. While paused, writes fail and reads keep working.
    pub fn set_paused(env: Env, paused: bool) -> Result<(), Error> {
        require_admin(&env)?;
        env.storage().instance().set(&DataKey::Paused, &paused);
        PausedSet { paused }.publish(&env);
        Ok(())
    }

    /// Record a milestone that was released to the creator.
    #[allow(clippy::too_many_arguments)]
    pub fn record_receipt(
        env: Env,
        caller: Address,
        receipt_id: BytesN<32>,
        campaign_slug: String,
        spot_id: String,
        creator: Address,
        sponsor: Address,
        escrow_contract: Address,
        amount_usdc: i128,
        evidence_hash: BytesN<32>,
    ) -> Result<(), Error> {
        let input = Input {
            receipt_id,
            campaign_slug,
            spot_id,
            creator,
            sponsor,
            escrow_contract,
            amount_usdc,
            evidence_hash,
        };
        let receipt = store_receipt(&env, &caller, input, ReceiptStatus::Released)?;

        let mut creator_stats = read_creator(&env, &receipt.creator);
        creator_stats.completed_milestones = creator_stats
            .completed_milestones
            .checked_add(1)
            .ok_or(Error::Overflow)?;
        creator_stats.total_usdc_earned = creator_stats
            .total_usdc_earned
            .checked_add(receipt.amount_usdc)
            .ok_or(Error::Overflow)?;

        let mut sponsor_stats = read_sponsor(&env, &receipt.sponsor);
        sponsor_stats.sponsored_milestones = sponsor_stats
            .sponsored_milestones
            .checked_add(1)
            .ok_or(Error::Overflow)?;
        sponsor_stats.total_usdc_sponsored = sponsor_stats
            .total_usdc_sponsored
            .checked_add(receipt.amount_usdc)
            .ok_or(Error::Overflow)?;

        write_creator(&env, &receipt.creator, &creator_stats);
        write_sponsor(&env, &receipt.sponsor, &sponsor_stats);
        write_receipt(&env, &receipt);

        ReceiptRecorded {
            receipt_id: receipt.receipt_id,
            creator: receipt.creator,
            sponsor: receipt.sponsor,
            escrow_contract: receipt.escrow_contract,
            amount_usdc: receipt.amount_usdc,
            evidence_hash: receipt.evidence_hash,
        }
        .publish(&env);
        Ok(())
    }

    /// Record a milestone that went through a dispute, refunded to the sponsor or released to the creator.
    #[allow(clippy::too_many_arguments)]
    pub fn record_dispute(
        env: Env,
        caller: Address,
        receipt_id: BytesN<32>,
        campaign_slug: String,
        spot_id: String,
        creator: Address,
        sponsor: Address,
        escrow_contract: Address,
        amount_usdc: i128,
        evidence_hash: BytesN<32>,
        refunded_to_sponsor: bool,
    ) -> Result<(), Error> {
        let status = if refunded_to_sponsor {
            ReceiptStatus::DisputedRefunded
        } else {
            ReceiptStatus::DisputedReleased
        };
        let input = Input {
            receipt_id,
            campaign_slug,
            spot_id,
            creator,
            sponsor,
            escrow_contract,
            amount_usdc,
            evidence_hash,
        };
        let receipt = store_receipt(&env, &caller, input, status)?;

        let mut creator_stats = read_creator(&env, &receipt.creator);
        creator_stats.disputed_milestones = creator_stats
            .disputed_milestones
            .checked_add(1)
            .ok_or(Error::Overflow)?;

        let mut sponsor_stats = read_sponsor(&env, &receipt.sponsor);
        sponsor_stats.disputed_milestones = sponsor_stats
            .disputed_milestones
            .checked_add(1)
            .ok_or(Error::Overflow)?;
        if refunded_to_sponsor {
            sponsor_stats.total_usdc_refunded = sponsor_stats
                .total_usdc_refunded
                .checked_add(receipt.amount_usdc)
                .ok_or(Error::Overflow)?;
        }

        write_creator(&env, &receipt.creator, &creator_stats);
        write_sponsor(&env, &receipt.sponsor, &sponsor_stats);
        write_receipt(&env, &receipt);

        DisputeRecorded {
            receipt_id: receipt.receipt_id,
            creator: receipt.creator,
            sponsor: receipt.sponsor,
            escrow_contract: receipt.escrow_contract,
            amount_usdc: receipt.amount_usdc,
            evidence_hash: receipt.evidence_hash,
            status: receipt.status,
        }
        .publish(&env);
        Ok(())
    }

    /// True only if the receipt exists and its stored evidence hash equals `expected_hash`.
    pub fn verify_evidence(env: Env, receipt_id: BytesN<32>, expected_hash: BytesN<32>) -> bool {
        match Self::get_receipt(env, receipt_id) {
            Some(receipt) => receipt.evidence_hash == expected_hash,
            None => false,
        }
    }

    pub fn get_receipt(env: Env, receipt_id: BytesN<32>) -> Option<SponsorshipReceipt> {
        let key = DataKey::Receipt(receipt_id);
        let receipt: Option<SponsorshipReceipt> = env.storage().persistent().get(&key);
        if receipt.is_some() {
            env.storage()
                .persistent()
                .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
        }
        receipt
    }

    /// Zeroed stats for a creator with no history.
    pub fn get_creator_stats(env: Env, creator: Address) -> CreatorStats {
        read_creator(&env, &creator)
    }

    /// Zeroed stats for a sponsor with no history.
    pub fn get_sponsor_stats(env: Env, sponsor: Address) -> SponsorStats {
        read_sponsor(&env, &sponsor)
    }

    pub fn total_receipts(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::TotalReceipts)
            .unwrap_or(0)
    }

    pub fn is_paused(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&DataKey::Paused)
            .unwrap_or(false)
    }

    pub fn is_recorder(env: Env, recorder: Address) -> bool {
        env.storage()
            .persistent()
            .get(&DataKey::Recorder(recorder))
            .unwrap_or(false)
    }

    /// Panics with `NotInitialized` before `initialize`.
    pub fn admin(env: Env) -> Address {
        match env.storage().instance().get(&DataKey::Admin) {
            Some(admin) => admin,
            None => soroban_sdk::panic_with_error!(&env, Error::NotInitialized),
        }
    }
}

struct Input {
    receipt_id: BytesN<32>,
    campaign_slug: String,
    spot_id: String,
    creator: Address,
    sponsor: Address,
    escrow_contract: Address,
    amount_usdc: i128,
    evidence_hash: BytesN<32>,
}

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn load_admin(env: &Env) -> Result<Address, Error> {
    env.storage()
        .instance()
        .get(&DataKey::Admin)
        .ok_or(Error::NotInitialized)
}

fn require_admin(env: &Env) -> Result<Address, Error> {
    let admin = load_admin(env)?;
    admin.require_auth();
    bump_instance(env);
    Ok(admin)
}

/// Shared gate for both writers: auth, role, pause, input rules and the duplicate check.
/// Returns the receipt to store. Nothing is written here.
fn store_receipt(
    env: &Env,
    caller: &Address,
    input: Input,
    status: ReceiptStatus,
) -> Result<SponsorshipReceipt, Error> {
    let admin = load_admin(env)?;
    caller.require_auth();
    let is_recorder: bool = env
        .storage()
        .persistent()
        .get(&DataKey::Recorder(caller.clone()))
        .unwrap_or(false);
    if *caller != admin && !is_recorder {
        return Err(Error::Unauthorized);
    }
    if env
        .storage()
        .instance()
        .get(&DataKey::Paused)
        .unwrap_or(false)
    {
        return Err(Error::Paused);
    }
    if input.amount_usdc <= 0 {
        return Err(Error::InvalidAmount);
    }
    if input.creator == input.sponsor {
        return Err(Error::SameParty);
    }
    if input.campaign_slug.is_empty() || input.spot_id.is_empty() {
        return Err(Error::EmptyField);
    }
    if input.campaign_slug.len() > MAX_FIELD_LEN || input.spot_id.len() > MAX_FIELD_LEN {
        return Err(Error::FieldTooLong);
    }
    if env
        .storage()
        .persistent()
        .has(&DataKey::Receipt(input.receipt_id.clone()))
    {
        return Err(Error::DuplicateReceipt);
    }
    let total: u64 = env
        .storage()
        .instance()
        .get(&DataKey::TotalReceipts)
        .unwrap_or(0);
    let next = total.checked_add(1).ok_or(Error::Overflow)?;
    env.storage().instance().set(&DataKey::TotalReceipts, &next);
    bump_instance(env);
    Ok(SponsorshipReceipt {
        receipt_id: input.receipt_id,
        campaign_slug: input.campaign_slug,
        spot_id: input.spot_id,
        creator: input.creator,
        sponsor: input.sponsor,
        escrow_contract: input.escrow_contract,
        amount_usdc: input.amount_usdc,
        evidence_hash: input.evidence_hash,
        status,
        recorded_at: env.ledger().timestamp(),
        recorded_by: caller.clone(),
    })
}

fn write_receipt(env: &Env, receipt: &SponsorshipReceipt) {
    let key = DataKey::Receipt(receipt.receipt_id.clone());
    env.storage().persistent().set(&key, receipt);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn read_creator(env: &Env, creator: &Address) -> CreatorStats {
    env.storage()
        .persistent()
        .get(&DataKey::Creator(creator.clone()))
        .unwrap_or_default()
}

fn write_creator(env: &Env, creator: &Address, stats: &CreatorStats) {
    let key = DataKey::Creator(creator.clone());
    env.storage().persistent().set(&key, stats);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn read_sponsor(env: &Env, sponsor: &Address) -> SponsorStats {
    env.storage()
        .persistent()
        .get(&DataKey::Sponsor(sponsor.clone()))
        .unwrap_or_default()
}

fn write_sponsor(env: &Env, sponsor: &Address, stats: &SponsorStats) {
    let key = DataKey::Sponsor(sponsor.clone());
    env.storage().persistent().set(&key, stats);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
}
