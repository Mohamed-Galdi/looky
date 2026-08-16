-- CreateTable
CREATE TABLE "remotive_jobs" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleNormalized" TEXT NOT NULL,
    "companyName" TEXT,
    "url" TEXT NOT NULL,
    "companyLogo" TEXT,
    "category" TEXT,
    "jobType" TEXT,
    "salary" TEXT,
    "candidateRequiredLocation" TEXT,
    "description" TEXT NOT NULL,
    "descriptionHtml" TEXT,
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

    CONSTRAINT "remotive_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "remotive_jobs_externalId_key" ON "remotive_jobs"("externalId");

-- CreateIndex
CREATE INDEX "remotive_jobs_titleNormalized_publishedAt_idx" ON "remotive_jobs"("titleNormalized", "publishedAt");

-- CreateIndex
CREATE INDEX "remotive_jobs_status_idx" ON "remotive_jobs"("status");

-- AlterTable: add Remotive thresholds and rate-limit timestamp
ALTER TABLE "Settings" ADD COLUMN "remotiveKeywordThreshold" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "Settings" ADD COLUMN "remotiveTelegramThreshold" INTEGER NOT NULL DEFAULT 70;
ALTER TABLE "Settings" ADD COLUMN "remotiveLastFetchedAt" TIMESTAMP(3);
