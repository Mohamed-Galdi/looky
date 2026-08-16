# Platform Refactor — Status & TODO

Refactor of the job pipeline from a single `Job` model to **per-platform storage and processing** (Upwork + Baaeed), keeping the existing AI, Telegram, RSS, and auth behavior intact.

---

## Completed

- **Per-platform models** replace the single `Job`: `UpworkJob` and `BaaeedJob`, each with unique `externalId` keying (`migrations/20260815140000_platform_jobs`, `20260815144422_add_platform_maps`). Upwork jobs key on `externalId`; Baaeed dedupes by `externalId` or `(titleNormalized, publishedAt)` and bumps `lastSeenAt`.
- **`Feed`** is now Baaeed's RSS registry only — no `feedId` relation to jobs. The legacy "upwork" RSS feed was **disabled** (its `tryvibeworker.com/feed.xml` endpoint returns 401; Upwork now runs through the Apify/Vibeworker actor).
- **`lib/platforms/`**: `types.ts` (per-platform settings helpers: `keywordThresholdFor`, `telegramThresholdFor`, `parseUpworkFilters`, `isPlatformSlug`; `UpworkFilters` — Baaeed has no filter config), `filters.ts` (Upwork-only `filterUpworkJob`), `upwork-fetcher.ts` (Vibeworker Apify actor via `run-sync-get-dataset-items`, validates URLs with `isUpworkUrl` so non-upwork.com results are dropped), `dedupe.ts`.
- **Scoring is global.** `ScoringRule` lost its `platform` column (`migrations/20260815150000_shared_scoring_rules`) — one shared keyword/weight list (including negative-weight exclusions) applies to both platforms. Only the keyword/telegram **thresholds** stay per platform.
- **Cron** (`app/api/cron/check/route.ts`): independent Upwork and Baaeed pipelines — one platform's failure never stops the other. Both pipelines score against the same global rules; only Upwork runs `filterUpworkJob`. Shared `AiBudget` (default `maxJobsPerCheck`, 10) caps AI calls per run; `backfillNotifications` sends exactly-once via `maybeNotifyJob`'s atomic claim. Response: `ok`, `feedsProcessed` (Baaeed RSS feeds only), `platformsProcessed` (0–2: how many platform pipelines ran), `jobsCreated`, `jobsDuplicated`, `jobsIgnored`, `jobsAiProcessed`, `jobsAiFailed`, `jobsNotified`, `jobsBackfilled`, `errors[]`.
- **API**:
  - `GET /api/jobs` — requires `platform`, optional `status`/`minAiScore`/`search`/`page`/`pageSize`; every row is normalized through `serializeJob` (single shared shape: `publishedAt`, `url`, `meta`, …).
  - `PATCH /api/jobs/[platform]/[id]` (APPLIED/IGNORED, sets `appliedAt`/`ignoreReason:"manual"`, accepts editable `proposal`; P2025 → 404) and `POST /api/jobs/[platform]/[id]/regenerate`.
  - `GET/PATCH /api/settings` — per-platform `upworkKeywordThreshold`/`baaeedKeywordThreshold`, `upworkTelegramThreshold`/`baaeedTelegramThreshold`, `upworkFilters` (Json, Upwork-only), plus `upworkApiConfigured`/`upworkApiEndpointConfigured` booleans (keys never exposed).
  - `GET/POST /api/scoring` + `PATCH /api/scoring/[id]` — global rules, no `platform` field.
- **`lib/jobs.ts`**: platform dispatch (`findJob`, `updateJob`, `countJobs`, `listJobs`) plus `jobUrl`, `jobPublishedAt` (Upwork `postedAt` nullable → fall back to `firstSeenAt`), and `serializeJob`. Used by the SSR page, the jobs API, and the client table — no raw model rows ever reach the client.
- **`lib/stats.ts`**: weighted-average fix — `((upworkAvg.aiScore ?? 0) * upworkScored + (baaeedAvg.aiScore ?? 0) * baaeedScored) / totalScored`.
- **`lib/archive.ts`**: `runRetentionArchive()` archives expired jobs in **both** platform tables, never touching `APPLIED`/`ARCHIVED`.
- **AI** (`lib/ai/pipeline.ts`): `processJobWithAi(jobId, platform)` dispatches through `lib/jobs.ts`; `AiRun` is keyed by plain `jobId` + `platform` (no cross-table FK) — read history via `prisma.aiRun.findMany({ where: { platform, jobId } })`.
- **Telegram** (`lib/telegram/notify.ts`): `maybeNotifyJob(jobId, platform)`; Upwork notifications link `upworkUrl`.
- **UI**:
  - `/jobs` — `JobsPlatformTabs` (Upwork/Baaeed), `JobsTable` remounts per platform (`key={platform}`), detail at `/jobs/[platform]/[id]` (Upwork details grid: jobType/budget/experience/duration/connects/hours/client/skills; AI run history).
  - Settings — Profile, Scoring, Thresholds, AI, Telegram, General. **Scoring** is one merged tab (global rules table + Upwork filters); **Thresholds** is a dedicated tab for all four gates (keyword + notification thresholds per platform); Telegram holds credentials + test only. Sources/Filters tabs removed (platforms are added programmatically; Baaeed has no filters).
  - Date formatting pinned to `en-US` locale (fixes SSR/client hydration mismatch).
- **Seed / env**: `prisma/seed.ts` sets global Settings defaults, seeds the full shared keyword list once, deletes legacy `upwork-*`/stale `seed-*` rules, and registers the Baaeed RSS feed. `.env.example` documents `APIFY_API_TOKEN`, `VIBEWORKER_API_KEY`, optional `UPWORK_API_ENDPOINT`.
- **Scripts**: `scripts/db-analysis.ts`, `scripts/db-schema-dump.ts` rewritten without `any`; fixed the `as Record<string, unknown>` cast that broke `next build`.

## Verification so far

- `npx tsc --noEmit`, `npm run lint`, `npm run build` all pass.
- `npx prisma migrate status` → database schema up to date (8 migrations).
- Live cron run (`POST /api/cron/check`): created 36 jobs, dedup works, per-platform error isolation works.
  - Found & fixed: DB `Settings.openRouterApiKey` placeholder (`looky-admin`) overrode the valid env key → OpenRouter 401. Cleared it; env key now used.
  - Found & fixed: jobs API returned raw Upwork rows → client `new Date(undefined)` "Invalid time value". Fixed by `serializeJob`.
  - Found & fixed: `JobsTable` held stale state across platform-tab switches → `key={platform}`.
- AI end-to-end: a previously `AI_FAILED` baaeed job reprocessed to `READY` (aiScore 30, summary + 805-char proposal, successful `AiRun` via `openai/gpt-oss-20b:free`). Not notified because aiScore < baaeed telegram threshold (50).

## Remaining TODOs

1. **Cron NEW/AI_FAILED sweep (open bug).** The cron only AI-processes *newly created* jobs. The "jobs beyond the cap stay NEW and are picked up on the next check" comment has never been true — no sweep exists, so leftover `NEW` jobs and any `AI_FAILED` job need a manual "Regenerate" from the job page. Decide: add a sweep step that processes oldest `NEW`/`AI_FAILED` jobs up to the budget, or keep manual-only and fix the comment.
2. **Apply migrations + seed to production.** Run `npx prisma migrate deploy` (or Vercel post-deploy hook) and `prisma db seed` on the live Neon DB so the global scoring rules and new Settings defaults exist in prod. Verify the previous production `Settings` row values (keyword/telegram thresholds) are replaced by the per-platform ones.
3. **Production env vars.** Add `APIFY_API_TOKEN`, `VIBEWORKER_API_KEY`, optional `UPWORK_API_ENDPOINT` to Vercel (and GitHub Actions only if the action ever runs the Upwork path — it doesn't need them; it only calls `/api/cron/check`). Empty `UPWORK_API_ENDPOINT` falls back to the Vibeworker actor default.
4. **Confirm prod Upwork results are real.** First prod check with keys set: confirm `upworkUrl` passes `isUpworkUrl` for every stored job and `jobsAiProcessed`/`jobsNotified` behave. If a job ever appears with a non-upwork.com URL, the record was rejected upstream — check the fetcher normalization.
5. **Telegram deep links for Upwork.** "Open in Looky" for Upwork jobs links to `/jobs/upwork/:id` (works); verify the formatted message renders correctly with the longer Upwork URLs.
6. **Dashboard sanity.** Confirm the overview cards / charts reflect both platforms (Upwork had only IGNORED rows during testing; the NEW/READY counts and weighted-average AI score math).
7. **Stale docs.** `docs/roadmap_progress.md` still claims "Prisma 6 is pinned on purpose" — the project now runs Prisma 7 with driver adapters (`PrismaPg`). Update the gotcha. Also its per-phase sections reference the old single-`Job` schema; consider a pointer to this document.
8. **`Feed.promptOverride` is now stored-but-unused** (jobs no longer link to feeds). Either drop the field/UI or wire it back as a per-platform prompt override when Baaeed/Upwork jobs are created.

## Relevant files

- `app/api/cron/check/route.ts` — two-isolated-platform cron.
- `app/api/jobs/route.ts`, `app/api/jobs/[platform]/[id]/route.ts`, `app/api/jobs/[platform]/[id]/regenerate/route.ts`.
- `app/api/settings/route.ts`, `app/api/scoring/route.ts`, `app/api/scoring/[id]/route.ts`.
- `app/(dashboard)/jobs/page.tsx`, `app/(dashboard)/jobs/[platform]/[id]/page.tsx`, `components/jobs/*`.
- `app/(dashboard)/settings/*`, `components/settings/*`.
- `lib/jobs.ts`, `lib/stats.ts`, `lib/archive.ts`, `lib/platforms/*`, `lib/dedupe/matcher.ts`, `lib/telegram/notify.ts`, `lib/ai/pipeline.ts`.
- `prisma/seed.ts`, `.env.example`.
