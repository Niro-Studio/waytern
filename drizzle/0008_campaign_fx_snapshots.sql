-- Auditable FX snapshot for campaigns budgeted in local currency. Additive and idempotent; no existing table is altered.
CREATE TABLE IF NOT EXISTS "campaign_fx_snapshots" (
  "campaign_id" uuid PRIMARY KEY NOT NULL,
  "currency" text NOT NULL,
  "rate" numeric(30, 14) NOT NULL,
  "twap" numeric(30, 14),
  "oracle_timestamp" bigint NOT NULL,
  "contract_id" text NOT NULL,
  "network" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "campaign_fx_snapshots" ADD CONSTRAINT "campaign_fx_snapshots_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
