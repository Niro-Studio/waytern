-- Wallet profiles and campaign status. Additive and idempotent: existing campaigns stay active.
CREATE TABLE IF NOT EXISTS "profiles" (
  "address" text PRIMARY KEY NOT NULL,
  "role" text NOT NULL,
  "display_name" text NOT NULL,
  "bio" text,
  "avatar_url" text,
  "website_url" text,
  "x_handle" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "profiles" ADD CONSTRAINT "profiles_role_check" CHECK ("role" in ('individual', 'community', 'sponsor'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_status_check" CHECK ("status" in ('active', 'cancelled'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
