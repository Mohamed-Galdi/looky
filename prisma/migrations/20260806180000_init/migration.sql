-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Profile" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "aboutMe" TEXT,
    "careerSummary" TEXT,
    "education" JSONB,
    "diplomas" JSONB,
    "experience" JSONB,
    "projects" JSONB,
    "skills" JSONB,
    "languages" JSONB,
    "certifications" JSONB,
    "github" TEXT,
    "portfolio" TEXT,
    "linkedin" TEXT,
    "proposalStyle" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "openRouterApiKey" TEXT,
    "aiModel" TEXT NOT NULL DEFAULT 'deepseek/deepseek-r1:free',
    "aiFallbackModel" TEXT DEFAULT 'meta-llama/llama-3.3-70b-instruct:free',
    "aiTemperature" DOUBLE PRECISION NOT NULL DEFAULT 0.6,
    "aiMaxTokens" INTEGER NOT NULL DEFAULT 1500,
    "systemPrompt" TEXT,
    "proposalPrompt" TEXT,
    "summaryPrompt" TEXT,
    "keywordThreshold" INTEGER NOT NULL DEFAULT 30,
    "telegramBotToken" TEXT,
    "telegramChatId" TEXT,
    "telegramThreshold" INTEGER NOT NULL DEFAULT 70,
    "timezone" TEXT NOT NULL DEFAULT 'Africa/Casablanca',
    "maxJobsPerCheck" INTEGER NOT NULL DEFAULT 10,
    "historyRetentionDays" INTEGER,
    "darkMode" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("id")
);
