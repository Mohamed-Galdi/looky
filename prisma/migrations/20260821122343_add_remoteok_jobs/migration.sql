-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "remoteokKeywordThreshold" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "remoteokTelegramThreshold" INTEGER NOT NULL DEFAULT 70;

-- CreateTable
CREATE TABLE "remoteok_jobs" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleNormalized" TEXT NOT NULL,
    "companyName" TEXT,
    "url" TEXT NOT NULL,
    "applyUrl" TEXT,
    "companyLogo" TEXT,
    "location" TEXT,
    "tags" JSONB,
    "salaryMin" DOUBLE PRECISION,
    "salaryMax" DOUBLE PRECISION,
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

    CONSTRAINT "remoteok_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "remoteok_jobs_externalId_key" ON "remoteok_jobs"("externalId");

-- CreateIndex
CREATE INDEX "remoteok_jobs_titleNormalized_publishedAt_idx" ON "remoteok_jobs"("titleNormalized", "publishedAt");

-- CreateIndex
CREATE INDEX "remoteok_jobs_status_idx" ON "remoteok_jobs"("status");

-- CreateIndex
CREATE INDEX "remotive_jobs_externalId_idx" ON "remotive_jobs"("externalId");
