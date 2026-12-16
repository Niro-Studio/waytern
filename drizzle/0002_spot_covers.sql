ALTER TABLE "spots" ADD COLUMN IF NOT EXISTS "covers" text;--> statement-breakpoint
ALTER TABLE "spots" ADD COLUMN IF NOT EXISTS "sponsor_gets" text;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "sponsor_name" text;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "sponsor_url" text;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN IF NOT EXISTS "sponsor_logo_url" text;--> statement-breakpoint
UPDATE "spots" SET "covers" = "name" WHERE "covers" IS NULL;--> statement-breakpoint
UPDATE "spots" SET "sponsor_gets" = "perk" WHERE "sponsor_gets" IS NULL;--> statement-breakpoint
UPDATE "spots" AS s
SET
  "covers" = CASE s."name"
    WHEN 'Flight' THEN 'Round-trip flight SJO → MAD'
    WHEN 'Lodging' THEN '4 nights near the venue'
    WHEN 'Ticket' THEN 'Event pass'
    ELSE s."covers"
  END,
  "sponsor_gets" = CASE s."name"
    WHEN 'Flight' THEN 'Your logo on the campaign page with a link to your site'
    WHEN 'Lodging' THEN 'Thank-you post after the trip'
    WHEN 'Ticket' THEN 'Your name listed with the other sponsors'
    ELSE s."sponsor_gets"
  END,
  "perk" = CASE s."name"
    WHEN 'Flight' THEN 'Your logo on the campaign page with a link to your site'
    WHEN 'Lodging' THEN 'Thank-you post after the trip'
    WHEN 'Ticket' THEN 'Your name listed with the other sponsors'
    ELSE s."perk"
  END
FROM "campaigns" AS c
WHERE s."campaign_id" = c."id" AND c."slug" = 'example-cartago-hackathon';--> statement-breakpoint
ALTER TABLE "spots" ALTER COLUMN "covers" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "spots" ALTER COLUMN "sponsor_gets" SET NOT NULL;
