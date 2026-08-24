-- Pipeline v2 (docs/pipeline_v2_notify_first.md): notify-first, manual proposals.
-- Hand-written (not a plain prisma diff) because data must be remapped BEFORE
-- narrowing the JobStatus enum: Postgres cannot drop enum values while rows
-- still use them.

-- 1) Legacy AI-era statuses collapse to NEW (proposal drafts are preserved;
--    users regenerate proposals on demand from the job page).
UPDATE "baaeed_jobs" SET "status" = 'NEW' WHERE "status" IN ('PROCESSING', 'AI_FAILED', 'READY');
UPDATE "wwr_jobs" SET "status" = 'NEW' WHERE "status" IN ('PROCESSING', 'AI_FAILED', 'READY');
UPDATE "remotive_jobs" SET "status" = 'NEW' WHERE "status" IN ('PROCESSING', 'AI_FAILED', 'READY');
UPDATE "remoteok_jobs" SET "status" = 'NEW' WHERE "status" IN ('PROCESSING', 'AI_FAILED', 'READY');
UPDATE "himalayas_jobs" SET "status" = 'NEW' WHERE "status" IN ('PROCESSING', 'AI_FAILED', 'READY');
UPDATE "mostaql_jobs" SET "status" = 'NEW' WHERE "status" IN ('PROCESSING', 'AI_FAILED', 'READY');

-- 2) Narrow the enum: NEW / APPLIED / IGNORED / ARCHIVED.
BEGIN;
CREATE TYPE "JobStatus_new" AS ENUM ('NEW', 'APPLIED', 'IGNORED', 'ARCHIVED');
ALTER TABLE "public"."baaeed_jobs" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."himalayas_jobs" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."mostaql_jobs" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."remoteok_jobs" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."remotive_jobs" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."wwr_jobs" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "baaeed_jobs" ALTER COLUMN "status" TYPE "JobStatus_new" USING ("status"::text::"JobStatus_new");
ALTER TABLE "wwr_jobs" ALTER COLUMN "status" TYPE "JobStatus_new" USING ("status"::text::"JobStatus_new");
ALTER TABLE "remotive_jobs" ALTER COLUMN "status" TYPE "JobStatus_new" USING ("status"::text::"JobStatus_new");
ALTER TABLE "remoteok_jobs" ALTER COLUMN "status" TYPE "JobStatus_new" USING ("status"::text::"JobStatus_new");
ALTER TABLE "himalayas_jobs" ALTER COLUMN "status" TYPE "JobStatus_new" USING ("status"::text::"JobStatus_new");
ALTER TABLE "mostaql_jobs" ALTER COLUMN "status" TYPE "JobStatus_new" USING ("status"::text::"JobStatus_new");
ALTER TYPE "JobStatus" RENAME TO "JobStatus_old";
ALTER TYPE "JobStatus_new" RENAME TO "JobStatus";
DROP TYPE "public"."JobStatus_old";
ALTER TABLE "baaeed_jobs" ALTER COLUMN "status" SET DEFAULT 'NEW';
ALTER TABLE "himalayas_jobs" ALTER COLUMN "status" SET DEFAULT 'NEW';
ALTER TABLE "mostaql_jobs" ALTER COLUMN "status" SET DEFAULT 'NEW';
ALTER TABLE "remoteok_jobs" ALTER COLUMN "status" SET DEFAULT 'NEW';
ALTER TABLE "remotive_jobs" ALTER COLUMN "status" SET DEFAULT 'NEW';
ALTER TABLE "wwr_jobs" ALTER COLUMN "status" SET DEFAULT 'NEW';
COMMIT;

-- 3) Settings: 12 keyword/telegram threshold columns collapse into 6
--    <platform>Threshold columns. Existing keyword thresholds carry over (they
--    gated ingest); the merged column now gates both storing and notifying.
ALTER TABLE "Settings" ADD COLUMN     "baaeedThreshold" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "wwrThreshold" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "remotiveThreshold" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "remoteokThreshold" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "himalayasThreshold" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "mostaqlThreshold" INTEGER NOT NULL DEFAULT 30;

UPDATE "Settings"
SET "baaeedThreshold"    = COALESCE("baaeedKeywordThreshold", 30),
    "wwrThreshold"       = COALESCE("wwrKeywordThreshold", 30),
    "remotiveThreshold"  = COALESCE("remotiveKeywordThreshold", 30),
    "remoteokThreshold"  = COALESCE("remoteokKeywordThreshold", 30),
    "himalayasThreshold" = COALESCE("himalayasKeywordThreshold", 30),
    "mostaqlThreshold"   = COALESCE("mostaqlKeywordThreshold", 30);

ALTER TABLE "Settings" DROP COLUMN "aiFallbackModel",
DROP COLUMN "aiModel",
DROP COLUMN "summaryPrompt",
DROP COLUMN "maxJobsPerCheck",
DROP COLUMN "baaeedKeywordThreshold",
DROP COLUMN "baaeedTelegramThreshold",
DROP COLUMN "wwrKeywordThreshold",
DROP COLUMN "wwrTelegramThreshold",
DROP COLUMN "remotiveKeywordThreshold",
DROP COLUMN "remotiveTelegramThreshold",
DROP COLUMN "remoteokKeywordThreshold",
DROP COLUMN "remoteokTelegramThreshold",
DROP COLUMN "himalayasKeywordThreshold",
DROP COLUMN "himalayasTelegramThreshold",
DROP COLUMN "mostaqlKeywordThreshold",
DROP COLUMN "mostaqlTelegramThreshold";

-- 4) Drop dead AI columns from every platform table; keep proposal,
--    keywordScore, notified.
ALTER TABLE "baaeed_jobs" DROP COLUMN "aiScore",
DROP COLUMN "summary",
DROP COLUMN "reasoning";

ALTER TABLE "wwr_jobs" DROP COLUMN "aiScore",
DROP COLUMN "summary",
DROP COLUMN "reasoning";

ALTER TABLE "remotive_jobs" DROP COLUMN "aiScore",
DROP COLUMN "summary",
DROP COLUMN "reasoning";

ALTER TABLE "remoteok_jobs" DROP COLUMN "aiScore",
DROP COLUMN "summary",
DROP COLUMN "reasoning";

ALTER TABLE "himalayas_jobs" DROP COLUMN "aiScore",
DROP COLUMN "summary",
DROP COLUMN "reasoning";

ALTER TABLE "mostaql_jobs" DROP COLUMN "aiScore",
DROP COLUMN "summary",
DROP COLUMN "reasoning";

-- 5) AiRun is replaced by ProposalMessage.
DROP TABLE "AiRun";

-- 6) Proposal conversation per job (jobId + platform discriminator).
CREATE TABLE "ProposalMessage" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "model" TEXT,
    "success" BOOLEAN,
    "errorMessage" TEXT,
    "latencyMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProposalMessage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProposalMessage_platform_jobId_idx" ON "ProposalMessage"("platform", "jobId");

-- 7) Free OpenRouter models for the on-demand generator's model picker.
CREATE TABLE "ProposalModel" (
    "id" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProposalModel_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProposalModel_model_key" ON "ProposalModel"("model");
