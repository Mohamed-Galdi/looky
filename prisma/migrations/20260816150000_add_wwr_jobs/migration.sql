-- We Work Remotely (WWR) integration, mirroring the baaeed_jobs pattern:
-- 1. Dedicated wwr_jobs table for WWR's RSS listings (dedup via guid/link).
-- 2. Per-platform keyword/telegram thresholds on Settings.
-- Existing baaeed_jobs / upwork_jobs tables are untouched.

CREATE TABLE "wwr_jobs" (
    "id" TEXT NOT NULL,
    "externalId" TEXT,
    "title" TEXT NOT NULL,
    "titleNormalized" TEXT NOT NULL,
    "company" TEXT,
    "url" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "descriptionHtml" TEXT,
    "region" TEXT,
    "country" TEXT,
    "state" TEXT,
    "skills" JSONB,
    "category" TEXT,
    "type" TEXT,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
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
    CONSTRAINT "wwr_jobs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "wwr_jobs_externalId_key" ON "wwr_jobs"("externalId");
CREATE INDEX "wwr_jobs_titleNormalized_publishedAt_idx" ON "wwr_jobs"("titleNormalized", "publishedAt");
CREATE INDEX "wwr_jobs_status_idx" ON "wwr_jobs"("status");

ALTER TABLE "Settings"
    ADD COLUMN "wwrKeywordThreshold" INTEGER NOT NULL DEFAULT 30,
    ADD COLUMN "wwrTelegramThreshold" INTEGER NOT NULL DEFAULT 70;
