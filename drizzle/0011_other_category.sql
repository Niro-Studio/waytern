-- Adds the "other" categories (individual and community). The category check is replaced with a wider one.
-- Idempotent: it can run more than once and never touches existing rows.
ALTER TABLE "campaigns" DROP CONSTRAINT IF EXISTS "campaigns_category_check";--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_category_check" CHECK ("category" in ('travel_to_event', 'education', 'equipment', 'founder_project', 'impact_project', 'community_organization', 'education_program', 'environment', 'other_individual', 'other_community'));
