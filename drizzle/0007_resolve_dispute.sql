-- Dispute resolution by the resolver wallet. Additive and idempotent.
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "resolution" text;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "resolved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "prepared_resolution" text;--> statement-breakpoint
ALTER TABLE "sponsorships" DROP CONSTRAINT IF EXISTS "sponsorships_status_check";--> statement-breakpoint
ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_status_check" CHECK ("status" in ('pending', 'funded', 'approved', 'disbursed', 'failed', 'expired', 'cancelled', 'refunded'));--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_resolution_check" CHECK ("resolution" is null or "resolution" in ('refund', 'release'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
ALTER TABLE "chain_transactions" DROP CONSTRAINT IF EXISTS "chain_transactions_operation_check";--> statement-breakpoint
ALTER TABLE "chain_transactions" ADD CONSTRAINT "chain_transactions_operation_check" CHECK ("operation" in ('deploy', 'fund', 'evidence', 'approve', 'release', 'dispute', 'resolve'));
