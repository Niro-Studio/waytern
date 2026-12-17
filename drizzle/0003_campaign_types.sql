-- Campaign types and categories. Additive and idempotent: existing rows become individual / travel_to_event.
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "campaign_type" text DEFAULT 'individual' NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "category" text DEFAULT 'travel_to_event' NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "title" text;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "cover_url" text;--> statement-breakpoint
UPDATE "campaigns" SET "title" = "event_name" WHERE "title" IS NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "title" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "event_name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "event_url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "location" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "deadline" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "evidence_url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "release_condition" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "spots" ADD COLUMN IF NOT EXISTS "release_condition" text;--> statement-breakpoint
ALTER TABLE "spots" ADD COLUMN IF NOT EXISTS "proof_type" text;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_type_check" CHECK ("campaign_type" in ('individual', 'community'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_category_check" CHECK ("category" in ('travel_to_event', 'education', 'equipment', 'founder_project', 'impact_project', 'community_organization', 'education_program', 'environment'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "spots" ADD CONSTRAINT "spots_proof_type_check" CHECK ("proof_type" is null or "proof_type" in ('link', 'photo', 'document'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
