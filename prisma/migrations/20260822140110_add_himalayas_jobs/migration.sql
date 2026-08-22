-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "himalayasKeywordThreshold" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "himalayasTelegramThreshold" INTEGER NOT NULL DEFAULT 70;

-- CreateTable
CREATE TABLE "himalayas_jobs" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleNormalized" TEXT NOT NULL,
    "companyName" TEXT,
    "companySlug" TEXT,
    "companyLogo" TEXT,
    "url" TEXT NOT NULL,
    "applicationLink" TEXT,
    "employmentType" TEXT,
    "locationRestrictions" JSONB,
    "timezoneRestriction" JSONB,
    "category" JSONB,
    "parentCategories" JSONB,
    "minSalary" DOUBLE PRECISION,
    "maxSalary" DOUBLE PRECISION,
    "salaryPeriod" TEXT,
    "currency" TEXT,
    "description" TEXT NOT NULL,
    "descriptionHtml" TEXT,
    "excerpt" TEXT,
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

    CONSTRAINT "himalayas_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "himalayas_jobs_externalId_key" ON "himalayas_jobs"("externalId");

-- CreateIndex
CREATE INDEX "himalayas_jobs_titleNormalized_publishedAt_idx" ON "himalayas_jobs"("titleNormalized", "publishedAt");

-- CreateIndex
CREATE INDEX "himalayas_jobs_status_idx" ON "himalayas_jobs"("status");
