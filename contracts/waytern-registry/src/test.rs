#![cfg(test)]
extern crate std;

use soroban_sdk::{
    testutils::{Address as _, Events as _, Ledger as _},
    Address, BytesN, Env, Event as _, String,
};

use crate::{
    events::{AdminChanged, DisputeRecorded, PausedSet, ReceiptRecorded, RecorderSet},
    CreatorStats, Error, ReceiptStatus, SponsorStats, WayternRegistry, WayternRegistryClient,
};

struct Ctx {
    env: Env,
    id: Address,
    admin: Address,
    recorder: Address,
}

impl Ctx {
    /// A fresh registry, initialized, with one authorized recorder and all auths mocked.
    fn new() -> Self {
        let env = Env::default();
        env.mock_all_auths();
        let id = env.register(WayternRegistry, ());
        let admin = Address::generate(&env);
        let recorder = Address::generate(&env);
        let ctx = Ctx {
            env,
            id,
            admin,
            recorder,
        };
        ctx.client().initialize(&ctx.admin);
        ctx.client().set_recorder(&ctx.recorder, &true);
        ctx
    }

    fn bare() -> Self {
        let env = Env::default();
        env.mock_all_auths();
        let id = env.register(WayternRegistry, ());
        let admin = Address::generate(&env);
        let recorder = Address::generate(&env);
        Ctx {
            env,
            id,
            admin,
            recorder,
        }
    }

    fn client(&self) -> WayternRegistryClient<'_> {
        WayternRegistryClient::new(&self.env, &self.id)
    }

    fn addr(&self) -> Address {
        Address::generate(&self.env)
    }

    fn rid(&self, n: u8) -> BytesN<32> {
        BytesN::from_array(&self.env, &[n; 32])
    }

    fn text(&self, value: &str) -> String {
        String::from_str(&self.env, value)
    }

    /// Record one receipt as the recorder with sensible defaults.
    fn receipt(&self, n: u8, creator: &Address, sponsor: &Address, amount: i128) {
        self.client().record_receipt(
            &self.recorder,
            &self.rid(n),
            &self.text("campaign-one"),
            &self.text("spot-1"),
            creator,
            sponsor,
            &self.addr(),
            &amount,
            &self.rid(n.wrapping_add(100)),
        );
    }

    fn dispute(&self, n: u8, creator: &Address, sponsor: &Address, amount: i128, refunded: bool) {
        self.client().record_dispute(
            &self.recorder,
            &self.rid(n),
            &self.text("campaign-one"),
            &self.text("spot-1"),
            creator,
            sponsor,
            &self.addr(),
            &amount,
            &self.rid(n.wrapping_add(100)),
            &refunded,
        );
    }
}

// ---------- initialization ----------

#[test]
fn initialize_sets_admin_and_defaults() {
    let ctx = Ctx::bare();
    ctx.client().initialize(&ctx.admin);
    assert_eq!(ctx.client().admin(), ctx.admin);
    assert!(!ctx.client().is_paused());
    assert_eq!(ctx.client().total_receipts(), 0);
}

#[test]
fn initialize_twice_is_rejected() {
    let ctx = Ctx::new();
    let result = ctx.client().try_initialize(&ctx.admin);
    assert_eq!(result, Err(Ok(Error::AlreadyInitialized)));
}

#[test]
fn initialize_by_another_admin_is_rejected_and_keeps_the_first() {
    let ctx = Ctx::new();
    let other = ctx.addr();
    assert_eq!(
        ctx.client().try_initialize(&other),
        Err(Ok(Error::AlreadyInitialized))
    );
    assert_eq!(ctx.client().admin(), ctx.admin);
}

#[test]
fn initialize_requires_the_admin_signature() {
    let env = Env::default();
    let id = env.register(WayternRegistry, ());
    let client = WayternRegistryClient::new(&env, &id);
    let admin = Address::generate(&env);
    assert!(client.try_initialize(&admin).is_err());
}

#[test]
fn admin_before_initialize_fails() {
    let ctx = Ctx::bare();
    assert!(ctx.client().try_admin().is_err());
}

#[test]
fn writes_before_initialize_report_not_initialized() {
    let ctx = Ctx::bare();
    let result = ctx.client().try_set_paused(&true);
    assert_eq!(result, Err(Ok(Error::NotInitialized)));
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let result = ctx.client().try_record_receipt(
        &ctx.admin,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    assert_eq!(result, Err(Ok(Error::NotInitialized)));
}

#[test]
fn reads_work_on_a_fresh_registry() {
    let ctx = Ctx::new();
    let someone = ctx.addr();
    assert_eq!(ctx.client().get_receipt(&ctx.rid(1)), None);
    assert_eq!(
        ctx.client().get_creator_stats(&someone),
        CreatorStats::default()
    );
    assert_eq!(
        ctx.client().get_sponsor_stats(&someone),
        SponsorStats::default()
    );
}

// ---------- admin rotation ----------

#[test]
fn set_admin_rotates_the_admin() {
    let ctx = Ctx::new();
    let next = ctx.addr();
    ctx.client().set_admin(&next);
    assert_eq!(ctx.client().admin(), next);
}

#[test]
fn set_admin_requires_the_current_admin_signature() {
    let env = Env::default();
    let id = env.register(WayternRegistry, ());
    let client = WayternRegistryClient::new(&env, &id);
    let admin = Address::generate(&env);
    env.mock_all_auths();
    client.initialize(&admin);
    env.set_auths(&[]);
    let next = Address::generate(&env);
    assert!(client.try_set_admin(&next).is_err());
    assert_eq!(client.admin(), admin);
}

#[test]
fn old_admin_loses_recording_rights_after_rotation() {
    let ctx = Ctx::new();
    let next = ctx.addr();
    ctx.client().set_admin(&next);
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let result = ctx.client().try_record_receipt(
        &ctx.admin,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    assert_eq!(result, Err(Ok(Error::Unauthorized)));
}

#[test]
fn new_admin_can_record_receipts() {
    let ctx = Ctx::new();
    let next = ctx.addr();
    ctx.client().set_admin(&next);
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.client().record_receipt(
        &next,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    assert_eq!(ctx.client().total_receipts(), 1);
}

#[test]
fn admin_rotation_emits_an_event() {
    let ctx = Ctx::new();
    let next = ctx.addr();
    ctx.client().set_admin(&next);
    assert_eq!(
        ctx.env.events().all(),
        [AdminChanged {
            old_admin: ctx.admin.clone(),
            new_admin: next
        }
        .to_xdr(&ctx.env, &ctx.id)]
    );
}

// ---------- recorders ----------

#[test]
fn recorder_can_be_authorized_and_revoked() {
    let ctx = Ctx::new();
    let extra = ctx.addr();
    assert!(!ctx.client().is_recorder(&extra));
    ctx.client().set_recorder(&extra, &true);
    assert!(ctx.client().is_recorder(&extra));
    ctx.client().set_recorder(&extra, &false);
    assert!(!ctx.client().is_recorder(&extra));
}

#[test]
fn recorder_setting_emits_events() {
    let ctx = Ctx::new();
    let extra = ctx.addr();
    ctx.client().set_recorder(&extra, &true);
    assert_eq!(
        ctx.env.events().all(),
        [RecorderSet {
            recorder: extra.clone(),
            allowed: true
        }
        .to_xdr(&ctx.env, &ctx.id)]
    );
    ctx.client().set_recorder(&extra, &false);
    assert_eq!(
        ctx.env.events().all(),
        [RecorderSet {
            recorder: extra,
            allowed: false
        }
        .to_xdr(&ctx.env, &ctx.id)]
    );
}

#[test]
fn set_recorder_requires_admin_signature() {
    let env = Env::default();
    let id = env.register(WayternRegistry, ());
    let client = WayternRegistryClient::new(&env, &id);
    let admin = Address::generate(&env);
    env.mock_all_auths();
    client.initialize(&admin);
    env.set_auths(&[]);
    assert!(client
        .try_set_recorder(&Address::generate(&env), &true)
        .is_err());
}

#[test]
fn unauthorized_caller_cannot_record_a_receipt() {
    let ctx = Ctx::new();
    let stranger = ctx.addr();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let result = ctx.client().try_record_receipt(
        &stranger,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    assert_eq!(result, Err(Ok(Error::Unauthorized)));
    assert_eq!(ctx.client().total_receipts(), 0);
}

#[test]
fn unauthorized_caller_cannot_record_a_dispute() {
    let ctx = Ctx::new();
    let stranger = ctx.addr();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let result = ctx.client().try_record_dispute(
        &stranger,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
        &true,
    );
    assert_eq!(result, Err(Ok(Error::Unauthorized)));
}

#[test]
fn revoked_recorder_is_rejected() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, 10);
    ctx.client().set_recorder(&ctx.recorder, &false);
    let result = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(2),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(3),
    );
    assert_eq!(result, Err(Ok(Error::Unauthorized)));
    assert_eq!(ctx.client().total_receipts(), 1);
}

#[test]
fn admin_can_record_without_being_a_recorder() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.client().record_receipt(
        &ctx.admin,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    let receipt = ctx.client().get_receipt(&ctx.rid(1)).unwrap();
    assert_eq!(receipt.recorded_by, ctx.admin);
}

#[test]
fn caller_signature_is_required_to_record() {
    let env = Env::default();
    let id = env.register(WayternRegistry, ());
    let client = WayternRegistryClient::new(&env, &id);
    let admin = Address::generate(&env);
    env.mock_all_auths();
    client.initialize(&admin);
    env.set_auths(&[]);
    let creator = Address::generate(&env);
    let sponsor = Address::generate(&env);
    let escrow = Address::generate(&env);
    let result = client.try_record_receipt(
        &admin,
        &BytesN::from_array(&env, &[1; 32]),
        &String::from_str(&env, "c"),
        &String::from_str(&env, "s"),
        &creator,
        &sponsor,
        &escrow,
        &10,
        &BytesN::from_array(&env, &[2; 32]),
    );
    assert!(result.is_err());
    assert_eq!(client.total_receipts(), 0);
}

// ---------- pause ----------

#[test]
fn pause_blocks_receipts_and_disputes() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.client().set_paused(&true);
    assert!(ctx.client().is_paused());
    let receipt = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    assert_eq!(receipt, Err(Ok(Error::Paused)));
    let dispute = ctx.client().try_record_dispute(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
        &true,
    );
    assert_eq!(dispute, Err(Ok(Error::Paused)));
    assert_eq!(ctx.client().total_receipts(), 0);
}

#[test]
fn pause_blocks_the_admin_too() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.client().set_paused(&true);
    let result = ctx.client().try_record_receipt(
        &ctx.admin,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    assert_eq!(result, Err(Ok(Error::Paused)));
}

#[test]
fn reads_keep_working_while_paused() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, 25);
    ctx.client().set_paused(&true);
    assert!(ctx.client().get_receipt(&ctx.rid(1)).is_some());
    assert!(ctx.client().verify_evidence(&ctx.rid(1), &ctx.rid(101)));
    assert_eq!(
        ctx.client()
            .get_creator_stats(&creator)
            .completed_milestones,
        1
    );
    assert_eq!(
        ctx.client()
            .get_sponsor_stats(&sponsor)
            .sponsored_milestones,
        1
    );
    assert_eq!(ctx.client().total_receipts(), 1);
    assert_eq!(ctx.client().admin(), ctx.admin);
}

#[test]
fn unpause_allows_writes_again() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.client().set_paused(&true);
    ctx.client().set_paused(&false);
    assert!(!ctx.client().is_paused());
    ctx.receipt(1, &creator, &sponsor, 10);
    assert_eq!(ctx.client().total_receipts(), 1);
}

#[test]
fn set_paused_requires_admin_signature() {
    let env = Env::default();
    let id = env.register(WayternRegistry, ());
    let client = WayternRegistryClient::new(&env, &id);
    let admin = Address::generate(&env);
    env.mock_all_auths();
    client.initialize(&admin);
    env.set_auths(&[]);
    assert!(client.try_set_paused(&true).is_err());
    assert!(!client.is_paused());
}

#[test]
fn pause_emits_an_event() {
    let ctx = Ctx::new();
    ctx.client().set_paused(&true);
    assert_eq!(
        ctx.env.events().all(),
        [PausedSet { paused: true }.to_xdr(&ctx.env, &ctx.id)]
    );
}

#[test]
fn recorders_can_still_be_managed_while_paused() {
    let ctx = Ctx::new();
    ctx.client().set_paused(&true);
    let extra = ctx.addr();
    ctx.client().set_recorder(&extra, &true);
    assert!(ctx.client().is_recorder(&extra));
}

// ---------- receipts: happy path ----------

#[test]
fn record_receipt_stores_every_field() {
    let ctx = Ctx::new();
    ctx.env.ledger().set_timestamp(1_700_000_000);
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let escrow = ctx.addr();
    ctx.client().record_receipt(
        &ctx.recorder,
        &ctx.rid(7),
        &ctx.text("data-science-bootcamp"),
        &ctx.text("spot-3"),
        &creator,
        &sponsor,
        &escrow,
        &10_000_000,
        &ctx.rid(9),
    );
    let receipt = ctx.client().get_receipt(&ctx.rid(7)).unwrap();
    assert_eq!(receipt.receipt_id, ctx.rid(7));
    assert_eq!(receipt.campaign_slug, ctx.text("data-science-bootcamp"));
    assert_eq!(receipt.spot_id, ctx.text("spot-3"));
    assert_eq!(receipt.creator, creator);
    assert_eq!(receipt.sponsor, sponsor);
    assert_eq!(receipt.escrow_contract, escrow);
    assert_eq!(receipt.amount_usdc, 10_000_000);
    assert_eq!(receipt.evidence_hash, ctx.rid(9));
    assert_eq!(receipt.status, ReceiptStatus::Released);
    assert_eq!(receipt.recorded_at, 1_700_000_000);
    assert_eq!(receipt.recorded_by, ctx.recorder);
}

#[test]
fn record_receipt_requires_and_uses_the_caller_auth() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, 10);
    let auths = ctx.env.auths();
    assert!(auths.iter().any(|(who, _)| *who == ctx.recorder));
}

#[test]
fn record_receipt_updates_both_stat_sheets() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, 120);
    assert_eq!(
        ctx.client().get_creator_stats(&creator),
        CreatorStats {
            completed_milestones: 1,
            disputed_milestones: 0,
            total_usdc_earned: 120
        }
    );
    assert_eq!(
        ctx.client().get_sponsor_stats(&sponsor),
        SponsorStats {
            sponsored_milestones: 1,
            disputed_milestones: 0,
            total_usdc_sponsored: 120,
            total_usdc_refunded: 0
        }
    );
}

#[test]
fn record_receipt_emits_one_structured_event() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let escrow = ctx.addr();
    ctx.client().record_receipt(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &escrow,
        &55,
        &ctx.rid(2),
    );
    assert_eq!(
        ctx.env.events().all(),
        [ReceiptRecorded {
            receipt_id: ctx.rid(1),
            creator,
            sponsor,
            escrow_contract: escrow,
            amount_usdc: 55,
            evidence_hash: ctx.rid(2)
        }
        .to_xdr(&ctx.env, &ctx.id)]
    );
}

#[test]
fn total_receipts_counts_receipts_and_disputes() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, 10);
    ctx.receipt(2, &creator, &sponsor, 10);
    ctx.dispute(3, &creator, &sponsor, 10, true);
    assert_eq!(ctx.client().total_receipts(), 3);
}

#[test]
fn smallest_amount_is_accepted() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, 1);
    assert_eq!(
        ctx.client().get_creator_stats(&creator).total_usdc_earned,
        1
    );
}

#[test]
fn a_field_of_exactly_the_limit_is_accepted() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let slug = "a".repeat(128);
    ctx.client().record_receipt(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text(&slug),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    assert_eq!(ctx.client().total_receipts(), 1);
}

// ---------- receipts: validation ----------

#[test]
fn duplicate_receipt_id_is_rejected() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, 10);
    let result = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &99,
        &ctx.rid(8),
    );
    assert_eq!(result, Err(Ok(Error::DuplicateReceipt)));
    assert_eq!(ctx.client().total_receipts(), 1);
    assert_eq!(
        ctx.client().get_creator_stats(&creator).total_usdc_earned,
        10
    );
}

#[test]
fn duplicate_id_is_rejected_across_receipts_and_disputes() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, 10);
    let result = ctx.client().try_record_dispute(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(8),
        &true,
    );
    assert_eq!(result, Err(Ok(Error::DuplicateReceipt)));
}

#[test]
fn stored_receipt_is_not_overwritten_by_a_duplicate() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, 10);
    let before = ctx.client().get_receipt(&ctx.rid(1)).unwrap();
    let _ = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("other"),
        &ctx.text("other"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &77,
        &ctx.rid(8),
    );
    assert_eq!(ctx.client().get_receipt(&ctx.rid(1)).unwrap(), before);
}

#[test]
fn zero_amount_is_rejected() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let result = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &0,
        &ctx.rid(2),
    );
    assert_eq!(result, Err(Ok(Error::InvalidAmount)));
}

#[test]
fn negative_amount_is_rejected() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let result = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &-5,
        &ctx.rid(2),
    );
    assert_eq!(result, Err(Ok(Error::InvalidAmount)));
    assert_eq!(ctx.client().get_receipt(&ctx.rid(1)), None);
}

#[test]
fn creator_equal_to_sponsor_is_rejected() {
    let ctx = Ctx::new();
    let same = ctx.addr();
    let result = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &same,
        &same,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    assert_eq!(result, Err(Ok(Error::SameParty)));
    assert_eq!(ctx.client().total_receipts(), 0);
}

#[test]
fn empty_campaign_slug_is_rejected() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let result = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text(""),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    assert_eq!(result, Err(Ok(Error::EmptyField)));
}

#[test]
fn empty_spot_id_is_rejected() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let result = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text(""),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    assert_eq!(result, Err(Ok(Error::EmptyField)));
}

#[test]
fn oversized_fields_are_rejected() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let long = "x".repeat(129);
    let slug = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text(&long),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    assert_eq!(slug, Err(Ok(Error::FieldTooLong)));
    let spot = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text(&long),
        &creator,
        &sponsor,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    assert_eq!(spot, Err(Ok(Error::FieldTooLong)));
}

#[test]
fn rejected_calls_emit_no_events_and_store_nothing() {
    let ctx = Ctx::new();
    let same = ctx.addr();
    let _ = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &same,
        &same,
        &ctx.addr(),
        &10,
        &ctx.rid(2),
    );
    assert_eq!(ctx.env.events().all().events().len(), 0);
    assert_eq!(ctx.client().get_receipt(&ctx.rid(1)), None);
}

// ---------- evidence ----------

#[test]
fn verify_evidence_matches_the_stored_hash() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, 10);
    assert!(ctx.client().verify_evidence(&ctx.rid(1), &ctx.rid(101)));
}

#[test]
fn verify_evidence_rejects_a_different_hash() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, 10);
    assert!(!ctx.client().verify_evidence(&ctx.rid(1), &ctx.rid(102)));
}

#[test]
fn verify_evidence_is_false_for_a_missing_receipt() {
    let ctx = Ctx::new();
    assert!(!ctx.client().verify_evidence(&ctx.rid(1), &ctx.rid(101)));
}

#[test]
fn verify_evidence_works_for_disputes() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.dispute(4, &creator, &sponsor, 10, false);
    assert!(ctx.client().verify_evidence(&ctx.rid(4), &ctx.rid(104)));
    assert!(!ctx.client().verify_evidence(&ctx.rid(4), &ctx.rid(105)));
}

#[test]
fn verify_evidence_needs_no_signature() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, 10);
    ctx.env.set_auths(&[]);
    assert!(ctx.client().verify_evidence(&ctx.rid(1), &ctx.rid(101)));
}

// ---------- aggregation ----------

#[test]
fn creator_stats_aggregate_across_milestones_and_sponsors() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let a = ctx.addr();
    let b = ctx.addr();
    ctx.receipt(1, &creator, &a, 100);
    ctx.receipt(2, &creator, &b, 250);
    ctx.receipt(3, &creator, &a, 50);
    let stats = ctx.client().get_creator_stats(&creator);
    assert_eq!(stats.completed_milestones, 3);
    assert_eq!(stats.total_usdc_earned, 400);
    assert_eq!(stats.disputed_milestones, 0);
}

#[test]
fn sponsor_stats_aggregate_across_milestones_and_creators() {
    let ctx = Ctx::new();
    let sponsor = ctx.addr();
    let a = ctx.addr();
    let b = ctx.addr();
    ctx.receipt(1, &a, &sponsor, 100);
    ctx.receipt(2, &b, &sponsor, 300);
    let stats = ctx.client().get_sponsor_stats(&sponsor);
    assert_eq!(stats.sponsored_milestones, 2);
    assert_eq!(stats.total_usdc_sponsored, 400);
}

#[test]
fn stats_are_kept_apart_per_address() {
    let ctx = Ctx::new();
    let c1 = ctx.addr();
    let c2 = ctx.addr();
    let s1 = ctx.addr();
    let s2 = ctx.addr();
    ctx.receipt(1, &c1, &s1, 10);
    ctx.receipt(2, &c2, &s2, 20);
    assert_eq!(ctx.client().get_creator_stats(&c1).total_usdc_earned, 10);
    assert_eq!(ctx.client().get_creator_stats(&c2).total_usdc_earned, 20);
    assert_eq!(ctx.client().get_sponsor_stats(&s1).total_usdc_sponsored, 10);
    assert_eq!(ctx.client().get_sponsor_stats(&s2).total_usdc_sponsored, 20);
}

#[test]
fn one_address_can_be_creator_and_sponsor_in_different_receipts() {
    let ctx = Ctx::new();
    let a = ctx.addr();
    let b = ctx.addr();
    ctx.receipt(1, &a, &b, 10);
    ctx.receipt(2, &b, &a, 30);
    assert_eq!(ctx.client().get_creator_stats(&a).total_usdc_earned, 10);
    assert_eq!(ctx.client().get_sponsor_stats(&a).total_usdc_sponsored, 30);
}

// ---------- disputes ----------

#[test]
fn dispute_refunded_updates_stats_and_status() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.dispute(1, &creator, &sponsor, 80, true);
    assert_eq!(
        ctx.client().get_receipt(&ctx.rid(1)).unwrap().status,
        ReceiptStatus::DisputedRefunded
    );
    assert_eq!(
        ctx.client().get_creator_stats(&creator),
        CreatorStats {
            completed_milestones: 0,
            disputed_milestones: 1,
            total_usdc_earned: 0
        }
    );
    assert_eq!(
        ctx.client().get_sponsor_stats(&sponsor),
        SponsorStats {
            sponsored_milestones: 0,
            disputed_milestones: 1,
            total_usdc_sponsored: 0,
            total_usdc_refunded: 80
        }
    );
}

#[test]
fn dispute_released_does_not_count_as_a_refund() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.dispute(1, &creator, &sponsor, 80, false);
    assert_eq!(
        ctx.client().get_receipt(&ctx.rid(1)).unwrap().status,
        ReceiptStatus::DisputedReleased
    );
    assert_eq!(
        ctx.client().get_creator_stats(&creator).disputed_milestones,
        1
    );
    assert_eq!(
        ctx.client().get_sponsor_stats(&sponsor).total_usdc_refunded,
        0
    );
}

#[test]
fn disputes_and_releases_aggregate_together() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, 100);
    ctx.dispute(2, &creator, &sponsor, 40, true);
    ctx.dispute(3, &creator, &sponsor, 60, true);
    ctx.dispute(4, &creator, &sponsor, 5, false);
    let c = ctx.client().get_creator_stats(&creator);
    assert_eq!(
        (
            c.completed_milestones,
            c.disputed_milestones,
            c.total_usdc_earned
        ),
        (1, 3, 100)
    );
    let s = ctx.client().get_sponsor_stats(&sponsor);
    assert_eq!((s.sponsored_milestones, s.disputed_milestones), (1, 3));
    assert_eq!((s.total_usdc_sponsored, s.total_usdc_refunded), (100, 100));
}

#[test]
fn dispute_validation_matches_receipts() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let zero = ctx.client().try_record_dispute(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &0,
        &ctx.rid(2),
        &true,
    );
    assert_eq!(zero, Err(Ok(Error::InvalidAmount)));
    let same = ctx.client().try_record_dispute(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &creator,
        &ctx.addr(),
        &5,
        &ctx.rid(2),
        &true,
    );
    assert_eq!(same, Err(Ok(Error::SameParty)));
    let empty = ctx.client().try_record_dispute(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text(""),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &5,
        &ctx.rid(2),
        &true,
    );
    assert_eq!(empty, Err(Ok(Error::EmptyField)));
    assert_eq!(ctx.client().total_receipts(), 0);
}

#[test]
fn record_dispute_emits_one_structured_event() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let escrow = ctx.addr();
    ctx.client().record_dispute(
        &ctx.recorder,
        &ctx.rid(1),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &escrow,
        &70,
        &ctx.rid(2),
        &true,
    );
    assert_eq!(
        ctx.env.events().all(),
        [DisputeRecorded {
            receipt_id: ctx.rid(1),
            creator,
            sponsor,
            escrow_contract: escrow,
            amount_usdc: 70,
            evidence_hash: ctx.rid(2),
            status: ReceiptStatus::DisputedRefunded,
        }
        .to_xdr(&ctx.env, &ctx.id)]
    );
}

// ---------- overflow ----------

#[test]
fn creator_earnings_overflow_is_refused_and_leaves_state_untouched() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    let other = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, i128::MAX);
    let result = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(2),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &other,
        &ctx.addr(),
        &1,
        &ctx.rid(3),
    );
    assert_eq!(result, Err(Ok(Error::Overflow)));
    assert_eq!(ctx.client().total_receipts(), 1);
    assert_eq!(ctx.client().get_receipt(&ctx.rid(2)), None);
    assert_eq!(
        ctx.client().get_creator_stats(&creator).total_usdc_earned,
        i128::MAX
    );
}

#[test]
fn sponsor_total_overflow_is_refused() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let other = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, i128::MAX);
    let result = ctx.client().try_record_receipt(
        &ctx.recorder,
        &ctx.rid(2),
        &ctx.text("c"),
        &ctx.text("s"),
        &other,
        &sponsor,
        &ctx.addr(),
        &1,
        &ctx.rid(3),
    );
    assert_eq!(result, Err(Ok(Error::Overflow)));
    assert_eq!(
        ctx.client().get_creator_stats(&other),
        CreatorStats::default()
    );
}

#[test]
fn refund_total_overflow_is_refused() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.dispute(1, &creator, &sponsor, i128::MAX, true);
    let result = ctx.client().try_record_dispute(
        &ctx.recorder,
        &ctx.rid(2),
        &ctx.text("c"),
        &ctx.text("s"),
        &creator,
        &sponsor,
        &ctx.addr(),
        &1,
        &ctx.rid(3),
        &true,
    );
    assert_eq!(result, Err(Ok(Error::Overflow)));
    assert_eq!(
        ctx.client().get_sponsor_stats(&sponsor).disputed_milestones,
        1
    );
}

#[test]
fn largest_single_amount_is_accepted() {
    let ctx = Ctx::new();
    let creator = ctx.addr();
    let sponsor = ctx.addr();
    ctx.receipt(1, &creator, &sponsor, i128::MAX);
    assert_eq!(
        ctx.client()
            .get_sponsor_stats(&sponsor)
            .total_usdc_sponsored,
        i128::MAX
    );
}
