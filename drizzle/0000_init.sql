CREATE TABLE "campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"builder_name" text NOT NULL,
	"builder_address" text NOT NULL,
	"event_name" text NOT NULL,
	"event_url" text NOT NULL,
	"location" text NOT NULL,
	"purpose" text NOT NULL,
	"budget_usdc" numeric(20, 7) NOT NULL,
	"missing_amount_usdc" numeric(20, 7) NOT NULL,
	"deadline" timestamp with time zone NOT NULL,
	"evidence_url" text NOT NULL,
	"release_condition" text NOT NULL,
	"network" text NOT NULL,
	"is_example" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaigns_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "chain_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sponsorship_id" uuid NOT NULL,
	"operation" text NOT NULL,
	"hash" text NOT NULL,
	"status" text NOT NULL,
	"amount_usdc" numeric(20, 7),
	"asset_code" text,
	"asset_issuer" text,
	"contract_id" text,
	"source_account" text,
	"explorer_url" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chain_transactions_hash_unique" UNIQUE("hash"),
	CONSTRAINT "chain_transactions_operation_check" CHECK ("chain_transactions"."operation" in ('deploy', 'fund', 'evidence', 'approve', 'release')),
	CONSTRAINT "chain_transactions_status_check" CHECK ("chain_transactions"."status" in ('verified', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "sponsorships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"spot_id" uuid NOT NULL,
	"sponsor_address" text NOT NULL,
	"engagement_id" text NOT NULL,
	"escrow_contract_id" text,
	"status" text NOT NULL,
	"reserved_until" timestamp with time zone NOT NULL,
	"approver_address" text NOT NULL,
	"release_signer_address" text NOT NULL,
	"service_provider_address" text NOT NULL,
	"receiver_address" text NOT NULL,
	"platform_address" text NOT NULL,
	"dispute_resolver_address" text NOT NULL,
	"evidence_url" text,
	"evidence_submitted_at" timestamp with time zone,
	"prepared_action" text,
	"prepared_hash" text,
	"prepared_evidence_url" text,
	"network" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sponsorships_engagement_id_unique" UNIQUE("engagement_id"),
	CONSTRAINT "sponsorships_status_check" CHECK ("sponsorships"."status" in ('pending', 'funded', 'approved', 'disbursed', 'failed', 'expired', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "spots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"name" text NOT NULL,
	"perk" text NOT NULL,
	"price_usdc" numeric(20, 7) NOT NULL,
	"status" text DEFAULT 'available' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "spots_status_check" CHECK ("spots"."status" in ('available', 'pending', 'funded', 'approved', 'disbursed', 'failed', 'expired'))
);
--> statement-breakpoint
ALTER TABLE "chain_transactions" ADD CONSTRAINT "chain_transactions_sponsorship_id_sponsorships_id_fk" FOREIGN KEY ("sponsorship_id") REFERENCES "public"."sponsorships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_spot_id_spots_id_fk" FOREIGN KEY ("spot_id") REFERENCES "public"."spots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spots" ADD CONSTRAINT "spots_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chain_transactions_sponsorship_idx" ON "chain_transactions" USING btree ("sponsorship_id");--> statement-breakpoint
CREATE INDEX "sponsorships_spot_idx" ON "sponsorships" USING btree ("spot_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sponsorships_one_open_per_spot" ON "sponsorships" USING btree ("spot_id") WHERE "sponsorships"."status" in ('pending', 'funded', 'approved', 'disbursed');--> statement-breakpoint
CREATE INDEX "spots_campaign_idx" ON "spots" USING btree ("campaign_id");