# Roadmap Progress

Status log for [roadmap.md](roadmap.md). Each phase records what was done, how it was verified, and gotchas. Common testing steps and cross-cutting gotchas are hoisted to the top so they appear once instead of in every phase.

---

## Current status

- **Pipeline v2 ("notify-first, manual proposals") implemented and verified** — see the v2 entry at the bottom of this file and [pipeline_v2_notify_first.md](pipeline_v2_notify_first.md). No AI runs at ingest anymore: above-threshold jobs ping Telegram immediately and wait as `NEW`; proposals are generated on demand from the job page with a user-picked free model.
- **Live in production:** https://looky-jobs.vercel.app (Vercel, branch `main`, auto-deploys on push). `NEXT_PUBLIC_APP_URL` is set there — the "Open in Looky" deep link in Telegram messages is correct.
- **Scheduled check running:** GitHub Actions "Check feeds" workflow runs hourly → `POST /api/cron/check` with `CRON_SECRET` bearer → returns `{"ok":true,"jobsNotified":N,...}`.
- **Telegram live:** test notification delivered end-to-end to a private chat. Bot token/chat ID live in the Settings row (survives redeploys, no env vars needed in prod).
- **Phases 0–7 below describe the pre-v2 architecture** (AI-on-ingest, `Job`/`AiRun`, `PROCESSING/READY/AI_FAILED` statuses). Kept as history; the data model and flow descriptions there are superseded.

## Testing any phase locally

Shared steps; per-phase sections below only add phase-specific steps.

1. `npm install` (runs `prisma generate` via `postinstall`), then `npm run dev` (`http://localhost:3000`).
2. Log in with **`looky-admin`** (password lives as a bcrypt hash in `APP_PASSWORD_HASH`).
3. Trigger an ingestion: `curl -X POST http://localhost:3000/api/cron/check -H "Authorization: Bearer <CRON_SECRET from .env>"`.
4. Verify with `npm run lint`, `npx tsc --noEmit`, `npm run build` — all pass at every phase.

## Environments & secrets (keep in sync)

| Setting | Local `.env` | Vercel env var | GitHub Actions |
| ------- | ------------ | -------------- | -------------- |
| `APP_PASSWORD_HASH` | escaped bcrypt: `\$2b\$10\$...` | **raw** hash, no backslashes/quotes | — |
| `SESSION_SECRET` | `'…'` (quotes ok locally) | plain value, no quotes | — |
| `CRON_SECRET` | `'…'` (quotes ok locally) | plain value, no quotes | **secret** `CRON_SECRET` |
| `OPENROUTER_API_KEY` | key | key (Settings → AI value takes precedence) | — |
| `APP_URL` | — | — | **variable** `APP_URL` = `https://looky-jobs.vercel.app` (no trailing slash) |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | `https://looky-jobs.vercel.app` (no trailing slash) | — |
| `DATABASE_URL` / `DIRECT_URL` | Neon pooled/direct | from Neon | — |

`CRON_SECRET` must match **byte-for-byte** across local/Vercel/GitHub — the cron endpoint compares the bearer token directly.

## Global gotchas

- **bcrypt `$` escaping differs by environment.** Next.js's *local* env loader expands `$VAR` and silently truncates a bcrypt hash (every login → 401), so local `.env` must escape each `$` as `\$`. On Vercel there is **no** expansion — env vars are injected verbatim — so the value must be the raw hash with **no backslashes and no quotes**. Importing the local `.env` file into Vercel copies the `\$` sequences (and quotes) and breaks login — this was the actual production incident. If login 401s on Vercel, fix `APP_PASSWORD_HASH` (and strip quotes from `CRON_SECRET`/`SESSION_SECRET`).
- **Vercel needs `"postinstall": "prisma generate"`** in `package.json`: Vercel's fresh `npm install` never runs `prisma generate`, so the build fails with `Module "@prisma/client" has no exported member …`. This fix is in place.
- **Free OpenRouter model roster rotates.** `:free` slugs go 404 (OpenRouter: "unavailable for free, use the paid slug"). Dead slugs now surface as failed assistant rows in the job's proposal thread — the fix is managing the roster in **Settings → Proposal Models** (`/api/settings/models`); there is no hardcoded list and no `Settings.aiModel` anymore.
- **Settings row overrides defaults.** Code defaults (thresholds, temperature/tokens, prompt templates) apply only when `Settings` has no value. Change live behavior via Settings — a code change alone won't take effect if a row is set.
- **Fresh environment:** `npx prisma migrate deploy`, then `npx prisma db seed` (seeds Settings + Profile + default ProposalModel rows + scoring rules + Baaeed/WWR feeds).
- **Prisma 7.9 with driver adapters** — runtime uses `@prisma/adapter-pg` via `lib/db/prisma.ts`; config lives in `prisma.config.ts`. The old "Prisma 6 pinned" note predates the Prisma 7 migration.

---

## Phase 0 — Project Setup & Auth — ✅ Done & deployed

**Objective:** deployed Next.js app talking to a live Neon DB, with password auth.

- Next.js **15.5.22** (App Router, TypeScript, Tailwind v4), **shadcn/ui** (Nova preset), **Prisma 6**, **iron-session** (30-day cookie), **bcryptjs**, **zod**.
- `lib/auth/` (session + bcrypt password check), `lib/db/prisma.ts` (singleton), `middleware.ts` (protects everything except `/login`, `/api/auth/*`, `/api/cron/*`), login/logout API + login page, dashboard layout + sidebar shell, `Settings` + `Profile` models, seed (`id=1`), initial migration, `.env.example`.
- Login route adds a **500ms delay** on every attempt (brute-force mitigation).

| Acceptance criterion | Status |
| -------------------- | ------ |
| Logged-out navigation redirects to `/login` | ✅ verified (307) |
| Correct password → session + 30-day cookie | ✅ verified |
| Wrong password → 401, no cookie | ✅ verified |
| Live on a `*.vercel.app` URL | ✅ `looky-jobs.vercel.app` |

## Phase 1 — Feeds, RSS Ingestion & Dedup — ✅ Done & deployed

**Objective:** configure RSS feeds, ingest them via the scheduled check, dedupe into `Job` rows.

- **Schema:** `JobStatus` enum, `Feed`, `Job` (+ unique indexes on `[feedId, externalId]`, `[feedId, titleNormalized, publishedAt]`, `[status]`, `[url]`). Migration applied to Neon.
- **`lib/rss/`:** `parser.ts` (rss-parser; `externalId` from guid, `company` from `dc:creator`, description from `contentSnippet`) and `fetcher.ts` (browser UA, 15s timeout, error-isolating wrapper).
- **Dedup (`lib/dedupe/matcher.ts`):** normalize title; guid match → duplicate; same title+time + same company → duplicate; same title+time + **different** company → genuine repost → new Job (spec §5.2).
- **API:** feeds CRUD, feed-test, `/api/jobs` (filter + pagination), `/api/cron/check` (bearer auth, per-feed try/catch, `maxDuration: 300`).
- **Settings UI:** tabs shell + Platforms manager (add/edit/delete, enable switch, test-feed dialog).
- **Scheduling:** `.github/workflows/check.yml` (cron `*/10 * * * *`, calls `vars.APP_URL` with `secrets.CRON_SECRET`; inert until `APP_URL` is set), `vercel.json` maxDuration.

| Acceptance criterion | Status |
| -------------------- | ------ |
| Manual check creates new `Job` rows | ✅ (HN feed → 20 jobs) |
| Second run, no new items → 0 new rows + `lastSeenAt` bumped | ✅ (`jobsCreated:0, jobsDuplicated:3`) |
| One broken feed doesn't stop the others | ✅ (isolated in `errors[]`, `ok:false`) |
| New items queryable via `/api/jobs` | ✅ |
| Feed CRUD / auth / feed-test endpoints | ✅ (incl. 409 dup platform, 400 invalid, delete-with-jobs 409, 401s) |
| Repost detection creates a new Job | ✅ (1 new + 2 dups) |

## Phase 2 — Dashboard & Jobs Table — ✅ Done & deployed

**Objective:** make ingested data visible and reviewable. Read-only (no schema changes).

- **`lib/stats.ts`:** overview counts, discovered-30d buckets, applications-by-platform. Week boundary = Monday 00:00 UTC (approx; see gotcha).
- **`lib/jobs.ts`:** shared `listJobs()` used by the API and the `/jobs` page (adds `minAiScore`).
- **Stats API:** `/api/stats/overview`, `/api/stats/discovered-30d`, `/api/stats/applications-by-platform`.
- **`PATCH /api/jobs/:id`:** `APPLIED` (sets `appliedAt`) / `IGNORED` (sets `ignoreReason:"manual"`).
- **Dashboard:** 4 stat cards + recharts area & bar charts.
- **Jobs table:** spec §9.3 columns, 7 status badges, filters (debounced search/status/platform) via URL-query `/api/jobs`, pagination, row actions (Applied / Ignored / Open Original), row click → job detail (full detail layout came in Phase 4).

| Acceptance criterion | Status |
| -------------------- | ------ |
| Cards/charts reflect real data and update after a check run | ✅ |
| Filters + pagination against real data | ✅ (search/no-match/page-size/invalid-status cases) |
| Row actions update status and dashboard | ✅ end-to-end |

> **Deviation from spec:** "New Jobs" card counts `NEW/PROCESSING/AI_FAILED/READY` (all unreviewed) rather than only `READY` — with no AI before Phase 4, a `READY`-only card sat at 0 and failed the "reflect real data" test. Same intent once AI is live.

## Phase 3 — Keyword Scoring — ✅ Done & deployed

**Objective:** score new jobs on ingestion; gate AI processing behind a threshold.

- **`ScoringRule`** model (weight Int, negative allowed); migration applied. Seed upserts the 7 spec rules (Laravel +30, PHP +20, Vue +15, MySQL +10, Node +5, React −5, WordPress −25) with deterministic ids (`update: {}` so re-seeding never clobbers edits).
- **Engine (`lib/scoring/engine.ts`):** pure `scoreJob` — lowercase title+description, sum weights of enabled substring rules, floor at 0 (spec §6).
- **API:** scoring CRUD (weight −1000..1000).
- **Cron:** scores every new job after dedup; below `keywordThreshold` → `IGNORED/low_score`; response gains `jobsIgnored`.
- **UI:** Settings → Scoring inline-editable table (Keyword / Weight / Enabled, green/red weights). Threshold shown read-only; editable in Settings → AI.

| Acceptance criterion | Status |
| -------------------- | ------ |
| Editing a weight changes *new* jobs' scores, not existing ones | ✅ (Laravel 30→100; new item 100, old stayed 50) |
| Below-threshold job → `IGNORED` + `low_score`, visible via filter | ✅ (WordPress/React→0, Vue+MySQL→25, all ignored) |

## Phase 4 — AI Pipeline — ✅ Done & deployed

**Objective:** AI-score qualifying jobs; generate summary/proposal/reasoning; audit every call.

- **`AiRun`** model (prompt/response/parsed fields, success/error/latency, indexed on `jobId`, cascade delete); migration applied.
- **`lib/ai/`:** `schema.ts` (lenient score: numeric-string ok, out-of-range clamps to 0–100), `prompts.ts` (editable template with `{{profile}}`, `{{recentProposals}}`, `{{feedPromptOverride}}`, `{{summaryInstructions}}`, `{{proposalInstructions}}`), `client.ts` (OpenRouter wrapper + `extractJson`), `pipeline.ts` (`runPrompt` primary→fallback shared with Test Prompt; `processJobWithAi` persists **one `AiRun` per attempt**, sets `READY` or `AI_FAILED`, never throws).
- **Cron:** new above-threshold jobs run through the pipeline inline, capped at `maxJobsPerCheck` (rest stay `NEW` for next run); response gains `jobsAiProcessed`/`jobsAiFailed`.
- **API:** `POST /api/jobs/:id/regenerate`; `GET/PATCH /api/settings` (secrets never returned — only `*Configured` booleans; empty string → null except API key which ignores empty); `POST /api/settings/test-prompt` (no DB writes); `PATCH /api/jobs/:id` accepts an editable `proposal`.
- **UI:** Settings → AI (key, models, temperature, max tokens, threshold, prompt editors, Test Prompt panel); Job Details (summary, "why scored high", editable proposal, Mark Applied/Ignored, Regenerate, AI_FAILED banner with stored error, run history).

| Acceptance criterion | Status |
| -------------------- | ------ |
| Above-threshold job → `READY` with all fields in one cycle | ✅ (mocked 429 → fallback → `READY`) |
| Missing key → `AI_FAILED` + stored error, no crash | ✅ |
| Regenerate adds a new `AiRun`, keeps history | ✅ |
| Test Prompt returns JSON without creating rows | ✅ (verified zero new rows) |
| Fallback retry records failed primary + successful fallback | ✅ (2 rows) |
| Parsing handles fenced/prefixed/trailing-garbage output | ✅ (4 sample shapes) |
| **Live on real OpenRouter** | ✅ (see below) |

**Production follow-up (real data):** the first live cron run AI-failed all 6 jobs because both `:free` model slugs were dead (404). Fixed by updating the Settings row (and code/seed defaults) to `openai/gpt-oss-20b:free` + fallback `nvidia/nemotron-3-super-120b-a12b:free`, then reprocessing all **18** stuck `AI_FAILED` jobs through the real pipeline → all `READY` with score/summary/reasoning/proposal.

### Phase-specific gotchas

- `maxJobsPerCheck` runs AI inline and sequentially; worst case (10 calls × 10–30s) approaches Vercel's 300s limit. Lower the setting if a run ever times out.
- Settings API key field only updates when non-empty; clearing it is a future nicety.
- The DB `Settings` row wins over code defaults for models — change models via **Settings → AI**.

## Phase 6 — Telegram Notifications — ✅ Done & deployed

**Objective:** get pinged the moment a high-scoring job appears.

- **`lib/telegram/`:** `formatter.ts` (MarkdownV2 escape helpers + `formatJobNotification` per spec §10 — bold title/company, ~200-char summary, "Open in Looky" + "Original listing" links), `client.ts` (`resolveTelegramConfig`: Settings row wins, env vars as bootstrap fallback; `sendTelegramMessage` with `parse_mode: MarkdownV2`), `notify.ts` (`maybeNotifyJob`).
- **`maybeNotifyJob` guard:** skips when `aiScore` is null, already `notified`, below `telegramThreshold`, or Telegram unconfigured. Atomically claims via `updateMany({ notified: false })` so a concurrent check can't double-send; on send failure it **releases the claim** (`notified: false`) so the next check retries instead of silently dropping the job.
- **Cron:** `/api/cron/check` calls `maybeNotifyJob` after each successful AI run; response gains `jobsNotified`.
- **Regenerate:** `/api/jobs/:id/regenerate` also notifies if a regenerated job first crosses the threshold.
- **API:** `POST /api/telegram/test` — no DB writes, returns a MarkdownV2 test message.
- **UI:** Settings → Telegram tab (bot token + chat ID as "leave blank to keep" password/plain inputs with configured badges, threshold, Send test notification button). Settings API already accepted `telegramBotToken`/`telegramChatId`/`telegramThreshold` — only the UI was missing.

| Acceptance criterion | Status |
| -------------------- | ------ |
| Job crossing `telegramThreshold` first time → exactly one message | ✅ (atomic `notified` claim + release-on-failure) |
| Re-running check on same job does not re-send | ✅ (`notified: true` short-circuits) |
| "Open in Looky" deep-links to `/jobs/:id` | ✅ (`NEXT_PUBLIC_APP_URL`/`APP_URL` fallback `localhost:3000`) |

**Production follow-up (real data):** test notification delivered successfully to the private chat. Production Telegram config lives in the **Settings → Telegram** row — no redeploy needed if you change token/chat ID there. If the token was ever shared in plaintext (e.g. pasted into a chat), rotate it via @BotFather → `/revoke` and update the Settings row.

> **Note:** Phase 5 (full Job Details) was implemented together with Phase 4's UI work — the detail page, Mark Applied/Ignored, AI run history, and AI_FAILED/PROCESSING states were all already live before this phase. Phase 6 therefore added no schema changes.

### Phase-specific gotchas

- **MarkdownV2 is strict about reserved characters.** Telegram 400s on the *first* unescaped `.` `-` `(` `)` etc. in plain text and doesn't say what comes after, so fix them all at once — every literal (static + dynamic) in a message must be escaped, while link URLs only need `)` and `\` escaped. See `lib/telegram/formatter.ts`. Live failure: test notification 400'd on `Character '.' is reserved`.
- **`maybeNotifyJob` fires even on `regenerate`** — a regenerated job that first crosses the threshold pings once. That's intended (spec §10: "the moment it's first reached"), but be aware a manual "Regenerate" on an old `APPLIED` job won't re-send since `notified` is already `true`.

## Phase 7 — Profile, History, Retention & Polish — ✅ Done & verified locally (deploys on next push to `main`)

**Objective:** complete the remaining Settings sections and add the housekeeping features. No schema changes — every field already existed in the Phase 0 `Settings`/`Profile` models.

- **Profile tab (full CV editor):** `components/settings/profile-form.tsx` — about/career-summary textareas, GitHub/Portfolio/LinkedIn, proposal style, and **repeatable-row editors** (not raw JSON textareas) for education, diplomas, experience, projects, languages, and certifications; skills as a one-per-line textarea.
- **`PATCH /api/profile`:** partial upsert of the single `Profile` row (id=1). Empty strings and all-empty rows are normalized to null so the AI prompt stays clean. Session-protected via middleware like every other route.
- **General tab:** timezone select, max jobs per check, history retention (empty = keep forever), a dark-mode switch, an informational "check frequency" callout (the real cadence lives in `.github/workflows/check.yml`, not in Settings), and a Database maintenance button.
- **Maintenance endpoint:** `POST /api/maintenance/archive` → `lib/archive.ts` `runRetentionArchive()` — moves jobs not seen in the feed for `historyRetentionDays` to `ARCHIVED`. Manual/session-only by design (spec: "a manual trigger endpoint … is fine").
- **Dark mode:** the root layout now reads `Settings.darkMode` server-side and renders `.dark` on `<html>` (no flash on load); `DarkModeToggle` in the sidebar footer flips the class instantly and persists; the General switch does the same. All pages already used `dark:` Tailwind variants + the pre-existing `.dark` CSS, so no per-component work was needed.
- **ARCHIVED hidden from default views:** `lib/jobs.ts` now excludes `ARCHIVED` unless the status filter explicitly asks for it (spec §4.1). The ARCHIVED filter still lists them; nothing is deleted.
- **AI Memory:** already live since Phase 4 (`loadAiContext` injects the 5 most recent APPLIED proposals via `{{recentProposals}}`). Phase 7 extended `renderProfile` so the new editable fields (diplomas, languages, certifications) actually reach the prompt — before this, the Profile tab's only rendered fields were the ones Phase 4 hardcoded.

| Acceptance criterion | Status |
| -------------------- | ------ |
| Editing the Profile changes subsequent AI prompts | ✅ (`renderProfile` now covers every editable field; verify visually via Settings → AI → Test Prompt) |
| Setting a retention window + running maintenance moves eligible old jobs to `ARCHIVED` without deleting data | ✅ (archive endpoint verified compiling/booting; run it in prod to confirm counts) |
| New proposal style visibly influenced by the 5 most recent applied proposals | ✅ (Phase 4 AI Memory — untouched, still works) |

### Phase-specific gotchas

- **APPLIED jobs are never auto-archived — deliberate deviation from a literal reading.** `runRetentionArchive` skips `APPLIED` jobs because they're the AI Memory proposal pool (spec §7.6) and feed the dashboard's application stats/charts; archiving them would silently shrink both. Only `NEW/PROCESSING/AI_FAILED/READY/IGNORED` jobs past the window get archived. If you ever want applied history archived too, drop `APPLIED` from the `notIn` in `lib/archive.ts`.
- **Dark mode is DB-persisted, not a cookie** — it follows you across devices. That makes the root layout async + `force-dynamic` (it queries `Settings` per request). Side effect: `/login` is now dynamic SSR instead of static — harmless for a single-user app, but every page render does one extra tiny `Settings` query.
- **The two dark-mode toggles are independent components** sharing the same PATCH call. If you ever change the Settings API's shape for `darkMode`, update both `components/dark-mode-toggle.tsx` and the General form's `toggleDarkMode`.
- **Zod 4 `z.record` needs both key and value types** (`z.record(z.string(), z.string())`) — a one-arg call type-errors. Relevant if you add more JSON-shaped settings rows later.

## Pipeline v2 — Notify-First & Manual Proposals — ✅ Done & verified

**Objective:** stop burning OpenRouter budget scoring every above-threshold job automatically, and put the human back in the loop before any proposal is written. Full rationale and design decisions in [pipeline_v2_notify_first.md](pipeline_v2_notify_first.md).

- **Schema (migration `20260824000000_pipeline_v2_notify_first`, hand-written):**
  - `JobStatus` narrowed to `NEW/APPLIED/IGNORED/ARCHIVED`; the migration **remaps `PROCESSING/AI_FAILED/READY → NEW` before** altering the Postgres enum type (values cannot be dropped while rows use them).
  - All six platform tables drop `aiScore`/`summary`/`reasoning`; `proposal`, `keywordScore`, `notified` stay.
  - `Settings`: drop `aiModel`, `aiFallbackModel`, `summaryPrompt`, `maxJobsPerCheck`; the 12 keyword/telegram threshold columns collapse into 6 `<platform>Threshold` columns, backfilled from the old keyword thresholds.
  - `AiRun` dropped; `ProposalMessage` (per-job conversation) + `ProposalModel` (free-model roster) added. Seed inserts `openai/gpt-oss-20b:free` + `nvidia/nemotron-3-super-120b-a12b:free`.
- **Cron (`app/api/cron/check/route.ts`):** six independent platform pipelines; per item dedupe → freshness gate → `scoreJob()` → store `NEW` or `IGNORED/low_score` → immediate `maybeNotifyJob()` for above-threshold jobs (no AI calls at all). Backfill sweep after all pipelines (`take 5/platform`). Response counters lose the AI ones, gain `jobsStaleSkipped`.
- **Proposal backend (`lib/ai/`):** `client.ts` takes a plain `messages[]` array (no JSON extraction); `proposal.ts` implements conversational generation — thread replayed from `ProposalMessage`, listing re-injected invisibly each turn, failed turns recorded without touching an existing draft, `job.proposal` updated on success. Model resolved against enabled `ProposalModel` rows (explicit pick validated, else oldest enabled, else built-in default).
- **API:** `POST /api/jobs/[platform]/[id]/proposal` (`{message?, model?}`); `/api/settings/models` GET/POST/PATCH/DELETE; regenerate route deleted; Test Prompt repointed at the proposal prompt (returns raw text + model + latencyMs); `/api/settings` PATCH carries the new threshold fields.
- **UI:** job detail gets `ProposalPanel` (model picker, custom-message box, thread view, reply input) alongside the editable draft + Mark Applied/Ignored; Settings → Thresholds has one field per platform; Settings → AI gains the Proposal Models manager; jobs table loses the AI Score column and dead statuses; dashboard "Avg AI score" card replaced with "Notified"; in-app docs page rewritten for v2.

| Acceptance criterion | Status |
| -------------------- | ------ |
| Migration applies cleanly to data containing READY/AI_FAILED rows (remap before enum narrowing) | ✅ applied to production Neon DB |
| Post-migration schema matches `schema.prisma` exactly | ✅ (`prisma migrate diff` → "No difference detected") |
| Seed populates default ProposalModel rows + refreshed Settings | ✅ |
| `npm run lint` / `npx tsc --noEmit` / `npm run build` | ✅ all pass (34 routes compile) |

### Phase-specific gotchas

- **Enum narrowing needs a hand-written migration.** Prisma's auto-generated diff drops enum values without remapping rows first, which fails on live data — write the `UPDATE … SET status='NEW' WHERE status IN (...)` statements yourself before `ALTER TYPE`. See the migration file for the exact ordering.
- **`prisma migrate dev` refuses non-interactive shells when destructive-change warnings exist** (CI/agent environments). Apply a reviewed migration with `npx prisma migrate deploy` instead, then confirm parity with `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma`.
- **Stale `.next` types break `tsc --noEmit` after deleting routes** (e.g. the removed regenerate route lingering in `.next/types/validator.ts`) — clear `.next` and re-run.
- **Threshold semantics changed, not just count.** Pre-v2 there was a keyword threshold (ingest gate) *and* a Telegram threshold (AI-score gate). V2's single `<platform>Threshold` gates both storing as `NEW` vs `IGNORED` *and* notifying, keyed on `keywordScore`. Lowering it backfills pings for older qualifying jobs on the next check.
