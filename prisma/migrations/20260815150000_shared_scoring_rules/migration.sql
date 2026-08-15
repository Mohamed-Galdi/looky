-- ScoringRule becomes global (one shared set applied to both platforms).
-- IF EXISTS guards: the live DB never had the per-platform column/index.
ALTER TABLE "ScoringRule" DROP COLUMN IF EXISTS "platform";
DROP INDEX IF EXISTS "ScoringRule_platform_enabled_idx";

-- Baaeed has no filters anymore — it relies purely on keyword score + threshold.
ALTER TABLE "Settings" DROP COLUMN IF EXISTS "baaeedFilters";
