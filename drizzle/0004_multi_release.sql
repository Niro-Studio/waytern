-- Multi-release escrow, disputes and sponsor recognition. Additive and idempotent: existing rows stay single-release.
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "escrow_mode" text;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "escrow_contract_id" text;--> statement-breakpoint
ALTER TABLE "spots" ADD COLUMN IF NOT EXISTS "milestone_index" integer;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "escrow_mode" text DEFAULT 'single' NOT NULL;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "milestone_index" integer;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "recognition_note" text;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "evidence_note" text;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "prepared_evidence_note" text;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "disputed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "dispute_reason" text;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "prepared_dispute_reason" text;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_escrow_mode_check" CHECK ("escrow_mode" is null or "escrow_mode" in ('single', 'multi'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_escrow_mode_check" CHECK ("escrow_mode" in ('single', 'multi'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
ALTER TABLE "chain_transactions" DROP CONSTRAINT IF EXISTS "chain_transactions_operation_check";--> statement-breakpoint
ALTER TABLE "chain_transactions" ADD CONSTRAINT "chain_transactions_operation_check" CHECK ("operation" in ('deploy', 'fund', 'evidence', 'approve', 'release', 'dispute'));
