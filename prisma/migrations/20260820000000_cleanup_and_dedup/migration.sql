-- Clean start: remove all jobs from both platform tables (the old unified Job
-- table migration incorrectly dumped every platform's rows into baaeed_jobs).
-- Also add unique indexes on `url` to support cross-platform dedup checks.

DELETE FROM "baaeed_jobs";
DELETE FROM "wwr_jobs";

-- Unique index on url enables efficient cross-platform dedup lookups
-- (findUnique is faster than findFirst for equality checks).
CREATE UNIQUE INDEX "baaeed_jobs_url_key" ON "baaeed_jobs"("url");
CREATE UNIQUE INDEX "wwr_jobs_url_key" ON "wwr_jobs"("url");
