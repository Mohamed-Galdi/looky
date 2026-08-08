-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('NEW', 'PROCESSING', 'AI_FAILED', 'READY', 'APPLIED', 'IGNORED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "Feed" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "rssUrl" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "checkInterval" INTEGER NOT NULL DEFAULT 600,
    "promptOverride" TEXT,
    "lastCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Feed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Job" (
    "id" TEXT NOT NULL,
    "feedId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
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
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Feed_platform_key" ON "Feed"("platform");

-- CreateIndex
CREATE INDEX "Job_feedId_externalId_idx" ON "Job"("feedId", "externalId");

-- CreateIndex
CREATE INDEX "Job_feedId_titleNormalized_publishedAt_idx" ON "Job"("feedId", "titleNormalized", "publishedAt");

-- CreateIndex
CREATE INDEX "Job_status_idx" ON "Job"("status");

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_feedId_fkey" FOREIGN KEY ("feedId") REFERENCES "Feed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
