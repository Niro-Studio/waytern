use soroban_sdk::{contractevent, Address, BytesN};

use crate::types::ReceiptStatus;

#[contractevent(topics = ["receipt_recorded"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ReceiptRecorded {
    #[topic]
    pub receipt_id: BytesN<32>,
    #[topic]
    pub creator: Address,
    pub sponsor: Address,
    pub escrow_contract: Address,
    pub amount_usdc: i128,
    pub evidence_hash: BytesN<32>,
}

#[contractevent(topics = ["dispute_recorded"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DisputeRecorded {
    #[topic]
    pub receipt_id: BytesN<32>,
    #[topic]
    pub creator: Address,
    pub sponsor: Address,
    pub escrow_contract: Address,
    pub amount_usdc: i128,
    pub evidence_hash: BytesN<32>,
    pub status: ReceiptStatus,
}

#[contractevent(topics = ["admin_changed"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AdminChanged {
    #[topic]
    pub old_admin: Address,
    pub new_admin: Address,
}

#[contractevent(topics = ["recorder_set"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RecorderSet {
    #[topic]
    pub recorder: Address,
    pub allowed: bool,
}

#[contractevent(topics = ["paused_set"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PausedSet {
    pub paused: bool,
}
