-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "mostaqlKeywordThreshold" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "mostaqlTelegramThreshold" INTEGER NOT NULL DEFAULT 70;

-- CreateTable
CREATE TABLE "mostaql_jobs" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleNormalized" TEXT NOT NULL,
    "company" TEXT,
    "url" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "descriptionHtml" TEXT,
    "budgetMin" DOUBLE PRECISION,
    "budgetMax" DOUBLE PRECISION,
    "deliveryDays" INTEGER,
    "skills" JSONB,
    "category" TEXT,
    "bidCount" INTEGER,
    "sourceStatus" TEXT,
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

    CONSTRAINT "mostaql_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mostaql_jobs_externalId_key" ON "mostaql_jobs"("externalId");

-- CreateIndex
CREATE UNIQUE INDEX "mostaql_jobs_url_key" ON "mostaql_jobs"("url");

-- CreateIndex
CREATE INDEX "mostaql_jobs_titleNormalized_publishedAt_idx" ON "mostaql_jobs"("titleNormalized", "publishedAt");

-- CreateIndex
CREATE INDEX "mostaql_jobs_status_idx" ON "mostaql_jobs"("status");
