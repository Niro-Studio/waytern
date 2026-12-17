ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "sponsor_surface" text;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_sponsor_surface_check" CHECK ("sponsor_surface" is null or "sponsor_surface" in ('laptop', 'suitcase', 'tshirt', 'jacket', 'banner', 'lanyard'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
