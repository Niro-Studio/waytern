-- Richer profiles and several proof types per milestone. Additive and idempotent.
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "story_image_url" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "instagram_handle" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "linkedin_url" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "github_handle" text;--> statement-breakpoint
-- proof_type now holds a comma separated list ('link', 'link,photo', ...). Existing single values stay valid.
ALTER TABLE "spots" DROP CONSTRAINT IF EXISTS "spots_proof_type_check";--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "spots" ADD CONSTRAINT "spots_proof_type_check" CHECK ("proof_type" is null or "proof_type" ~ '^(link|photo|document)(,(link|photo|document))*$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
