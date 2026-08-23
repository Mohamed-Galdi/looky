-- Remove the Upwork platform entirely: drop its jobs table and the
-- Upwork-specific Settings columns. The platform was disabled in the app
-- (fetch pipeline, jobs page, stats, settings) before this migration.

DROP TABLE IF EXISTS "upwork_jobs";

ALTER TABLE "Settings" DROP COLUMN IF EXISTS "upworkKeywordThreshold";
ALTER TABLE "Settings" DROP COLUMN IF EXISTS "upworkTelegramThreshold";
ALTER TABLE "Settings" DROP COLUMN IF EXISTS "upworkFilters";
