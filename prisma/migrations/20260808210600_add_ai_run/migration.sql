-- CreateTable
CREATE TABLE "AiRun" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "promptSystem" TEXT NOT NULL,
    "promptUser" TEXT NOT NULL,
    "rawResponse" TEXT,
    "parsedSummary" TEXT,
    "parsedProposal" TEXT,
    "parsedReasoning" TEXT,
    "parsedScore" INTEGER,
    "success" BOOLEAN NOT NULL,
    "errorMessage" TEXT,
    "latencyMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiRun_jobId_idx" ON "AiRun"("jobId");

-- AddForeignKey
ALTER TABLE "AiRun" ADD CONSTRAINT "AiRun_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;
