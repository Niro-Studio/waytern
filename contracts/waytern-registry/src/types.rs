use soroban_sdk::{contracttype, Address, BytesN, String};

/// Longest accepted campaign slug or spot id, in bytes.
pub const MAX_FIELD_LEN: u32 = 128;
/// Ledgers a stored entry stays alive after a write or a read (about 30 days at 5 seconds a ledger).
pub const TTL_EXTEND_TO: u32 = 518_400;
/// Entries are refreshed when fewer than this many ledgers remain (about 7 days).
pub const TTL_THRESHOLD: u32 = 120_960;

/// How the milestone ended.
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ReceiptStatus {
    /// Normal release: the creator was paid.
    Released,
    /// A dispute was resolved with a refund to the sponsor.
    DisputedRefunded,
    /// A dispute was resolved with the funds going to the creator.
    DisputedReleased,
}

/// Immutable proof that a milestone settled. It is a record only: no funds move through this contract.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SponsorshipReceipt {
    pub receipt_id: BytesN<32>,
    pub campaign_slug: String,
    pub spot_id: String,
    pub creator: Address,
    pub sponsor: Address,
    /// The Trustless Work escrow contract that held the USDC.
    pub escrow_contract: Address,
    /// USDC amount in stroops (7 decimals), always greater than zero.
    pub amount_usdc: i128,
    /// SHA-256 of the evidence the creator submitted.
    pub evidence_hash: BytesN<32>,
    pub status: ReceiptStatus,
    /// Ledger close time, in seconds since the Unix epoch.
    pub recorded_at: u64,
    pub recorded_by: Address,
}

/// Running record for a creator.
#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct CreatorStats {
    pub completed_milestones: u32,
    pub disputed_milestones: u32,
    pub total_usdc_earned: i128,
}

/// Running record for a sponsor.
#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct SponsorStats {
    pub sponsored_milestones: u32,
    pub disputed_milestones: u32,
    pub total_usdc_sponsored: i128,
    pub total_usdc_refunded: i128,
}

/// Storage keys. Config lives in instance storage, records in persistent storage.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    Admin,
    Paused,
    TotalReceipts,
    Recorder(Address),
    Receipt(BytesN<32>),
    Creator(Address),
    Sponsor(Address),
}
