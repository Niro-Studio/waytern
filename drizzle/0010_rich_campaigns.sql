-- Optional rich media on a campaign: pitch video, photo gallery and supporting documents.
-- Additive and idempotent. Every column is nullable or has a safe default, so existing rows stay valid.
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "video_url" text;
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "gallery_images" jsonb DEFAULT '[]'::jsonb;
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "attachments" jsonb DEFAULT '[]'::jsonb;
