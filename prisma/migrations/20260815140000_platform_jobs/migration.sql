-- Platform-based architecture migration.
-- 1. Existing Job rows move into baaeed_jobs (same ids keep AiRun history intact).
-- 2. New empty upwork_jobs table is created for the Vibeworker API.
-- 3. ScoringRule and AiRun gain a platform discriminator.
-- 4. Settings thresholds become per platform; the global ones are dropped.

-- Create baaeed_jobs (storage for Baaeed's RSS jobs).
CREATE TABLE "baaeed_jobs" (
    "id" TEXT NOT NULL,
    "externalId" TEXT,
    "title" TEXT NOT NULL,
    "titleNormalized" TEXT NOT NULL,
    "company" TEXT,
    "url" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "keywordScore" INTEGER NOT NULL DEFAULT 0,
    "aiScore" INTEGER,
    "summary" TEXT,
    "proposal" TEXT,
    "reasoning" TEXT,
    "status" "JobStatus" NOT NULL DEFAULT 'NEW',
    "ignoreReason" TEXT,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    "appliedAt" TIMESTAMP(3),
    "viewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "baaeed_jobs_pkey" PRIMARY KEY ("id")
);

-- Move existing jobs (all RSS-derived) into baaeed_jobs, keeping ids so AiRun
-- rows stay attached. DISTINCT ON guards against duplicate externalIds across
-- feeds (old schema had a non-unique composite index).
INSERT INTO "baaeed_jobs" (
    "id", "externalId", "title", "titleNormalized", "company", "url", "description",
    "publishedAt", "firstSeenAt", "lastSeenAt", "keywordScore", "aiScore", "summary",
    "proposal", "reasoning", "status", "ignoreReason", "notified", "appliedAt",
    "viewedAt", "createdAt"
)
SELECT DISTINCT ON ("externalId")
    "id", "externalId", "title", "titleNormalized", "company", "url", "description",
    "publishedAt", "firstSeenAt", "lastSeenAt", "keywordScore", "aiScore", "summary",
    "proposal", "reasoning", "status", "ignoreReason", "notified", "appliedAt",
    "viewedAt", "createdAt"
FROM "Job"
ORDER BY "externalId" NULLS LAST, "createdAt" DESC;

CREATE UNIQUE INDEX "baaeed_jobs_externalId_key" ON "baaeed_jobs"("externalId");
CREATE INDEX "baaeed_jobs_titleNormalized_publishedAt_idx" ON "baaeed_jobs"("titleNormalized", "publishedAt");
CREATE INDEX "baaeed_jobs_status_idx" ON "baaeed_jobs"("status");

-- Create upwork_jobs (empty — populated by the Vibeworker/Apify fetcher).
CREATE TABLE "upwork_jobs" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleNormalized" TEXT NOT NULL,
    "category" TEXT,
    "jobType" TEXT,
    "budget" DOUBLE PRECISION,
    "budgetMax" DOUBLE PRECISION,
    "experienceLevel" TEXT,
    "duration" TEXT,
    "connects" INTEGER,
    "hoursPerWeek" TEXT,
    "skills" JSONB,
    "clientLocation" TEXT,
    "clientPaymentVerified" BOOLEAN,
    "clientTotalSpent" TEXT,
    "clientHireRate" TEXT,
    "clientRating" DOUBLE PRECISION,
    "clientAvgRate" DOUBLE PRECISION,
    "description" TEXT NOT NULL,
    "upworkUrl" TEXT NOT NULL,
    "scores" JSONB,
    "postedAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3),
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "keywordScore" INTEGER NOT NULL DEFAULT 0,
    "aiScore" INTEGER,
    "summary" TEXT,
    "proposal" TEXT,
    "reasoning" TEXT,
    "status" "JobStatus" NOT NULL DEFAULT 'NEW',
    "ignoreReason" TEXT,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    "appliedAt" TIMESTAMP(3),
    "viewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "upwork_jobs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "upwork_jobs_externalId_key" ON "upwork_jobs"("externalId");
CREATE INDEX "upwork_jobs_status_idx" ON "upwork_jobs"("status");
CREATE INDEX "upwork_jobs_titleNormalized_idx" ON "upwork_jobs"("titleNormalized");
CREATE INDEX "upwork_jobs_postedAt_idx" ON "upwork_jobs"("postedAt");

-- ScoringRule becomes per platform. Existing rules (Baaeed's config) stay on
-- "baaeed".
ALTER TABLE "ScoringRule" ADD COLUMN "platform" TEXT NOT NULL DEFAULT 'baaeed';
CREATE INDEX "ScoringRule_platform_enabled_idx" ON "ScoringRule"("platform", "enabled");

-- AiRun gains a platform discriminator. Backfill from the job it belonged to
-- (all legacy rows are RSS/Baaeed jobs), then make it required.
ALTER TABLE "AiRun" ADD COLUMN "platform" TEXT;
UPDATE "AiRun"
SET "platform" = COALESCE(
    (SELECT "platform" FROM "Job" WHERE "Job"."id" = "AiRun"."jobId"),
    'baaeed'
);
ALTER TABLE "AiRun" ALTER COLUMN "platform" SET NOT NULL;
CREATE INDEX "AiRun_platform_jobId_idx" ON "AiRun"("platform", "jobId");

-- Settings: thresholds become per platform. Backfill from the old global values.
ALTER TABLE "Settings"
    ADD COLUMN "upworkKeywordThreshold" INTEGER NOT NULL DEFAULT 30,
    ADD COLUMN "upworkTelegramThreshold" INTEGER NOT NULL DEFAULT 70,
    ADD COLUMN "baaeedKeywordThreshold" INTEGER NOT NULL DEFAULT 30,
    ADD COLUMN "baaeedTelegramThreshold" INTEGER NOT NULL DEFAULT 70,
    ADD COLUMN "upworkFilters" JSONB,
    ADD COLUMN "baaeedFilters" JSONB;

UPDATE "Settings" SET
    "upworkKeywordThreshold" = "keywordThreshold",
    "baaeedKeywordThreshold" = "keywordThreshold",
    "upworkTelegramThreshold" = "telegramThreshold",
    "baaeedTelegramThreshold" = "telegramThreshold"
WHERE "id" = 1;

ALTER TABLE "Settings"
    DROP COLUMN "keywordThreshold",
    DROP COLUMN "telegramThreshold";

-- The old generic Job table (and its Feed relation) is gone. AiRun's cascade
-- FK to Job is dropped explicitly so the table can be removed while AiRun rows
-- remain (jobId is now a plain discriminator-resolved string).
ALTER TABLE "AiRun" DROP CONSTRAINT IF EXISTS "AiRun_jobId_fkey";
DROP TABLE "Job";
