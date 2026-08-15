-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "viewedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Settings" ALTER COLUMN "aiModel" SET DEFAULT 'openai/gpt-oss-20b:free',
ALTER COLUMN "aiFallbackModel" SET DEFAULT 'nvidia/nemotron-3-super-120b-a12b:free';
