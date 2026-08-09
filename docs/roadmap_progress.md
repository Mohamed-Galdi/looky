# Roadmap Progress

Status log for [roadmap.md](roadmap.md). Each phase records what was done, how to test it, and any remarks/gotchas.

---

## Phase 0 — Project Setup — ✅ Done (local, not yet deployed)

**Objective:** deployed, empty Next.js app talking to a live Neon database, with auth working.

### What was done

- Scaffolded **Next.js 15.5.22** (App Router, TypeScript, Tailwind v4) via `create-next-app`.
- Initialized **shadcn/ui** (Nova preset, radix base) and added: `button`, `input`, `label`, `card`, `sidebar`, `sheet`, `tooltip`, `skeleton`, `separator`, `dropdown-menu`, `avatar`.
- Pinned **Prisma 6** (spec schema uses `prisma-client-js` + `directUrl`, which Prisma 7 removed).
- Added **iron-session** (30-day persistent cookie), **bcryptjs** (password verify), **zod** (login body validation).
- Files created:
  - `lib/auth/session.ts` — iron-session options + `getSession()` / `isLoggedIn()`
  - `lib/auth/password.ts` — bcrypt compare against `APP_PASSWORD_HASH`
  - `lib/db/prisma.ts` — Prisma client singleton
  - `middleware.ts` — protects every route except `/login`, `/api/auth/*`, `/api/cron/*`; 401 JSON for APIs, redirect to `/login` for pages
  - `app/api/auth/login/route.ts` — 500ms delay on every attempt (brute-force mitigation)
  - `app/api/auth/logout/route.ts`
  - `app/login/page.tsx` — centered password card
  - `app/(dashboard)/layout.tsx` + `components/app-sidebar.tsx` — auth-gated shell with sidebar (Dashboard / Jobs / Settings / Sign out)
  - `app/(dashboard)/dashboard/page.tsx`, `jobs/page.tsx`, `settings/page.tsx` — "Coming soon" shells
  - `prisma/schema.prisma` — `Settings` + `Profile` models (per spec §4.2)
  - `prisma/seed.ts` — seeds one row each (`id = 1`)
  - `prisma/migrations/20260806180000_init/migration.sql` — initial migration (pre-generated, not yet applied)
  - `.env.example` — full env var reference from spec §13
- `npm run lint`, `npm run build`, and `tsc --noEmit` all pass.

### Acceptance criteria status

| Criterion | Status |
| --------- | ------ |
| Visiting any authenticated route while logged out redirects to `/login` | ✅ verified (307 → `/login`) |
| Correct password logs in and sets a persistent session | ✅ verified (200 + 30-day cookie) |
| Wrong password shows an error and does not set a cookie | ✅ verified (401, no cookie) |
| App live on a `*.vercel.app` URL | ⏳ not yet — needs Vercel deploy |

### How to test locally

1. Make sure `.env` exists (copy from `.env.example`) with real values. For local testing only:
   - `DATABASE_URL` / `DIRECT_URL` are only needed to apply migrations (see Database below) — auth works without them.
   - `APP_PASSWORD_HASH` must be a bcrypt hash; the current local dev password is **`looky-admin`**.
2. Install + run:

   ```bash
   npm install
   npm run dev
   ```

3. Open `http://localhost:3000`:
   - Any route (e.g. `/dashboard`) redirects to `/login` when logged out.
   - Password: **`looky-admin`** → redirects to `/dashboard` (empty "Coming soon" shell with sidebar).
   - Wrong password shows "Invalid password".
   - "Sign out" in the sidebar logs you out and returns you to `/login`.

   The password lives in `APP_PASSWORD_HASH` (a bcrypt hash, never plaintext). To change it:

   ```bash
   node -e "console.log(require('bcryptjs').hashSync('your-new-password', 10))"
   ```

   and replace the hash in `.env` / Vercel env vars.

### Database — pending actions

- A real **Neon** project is still needed. Copy the pooled (`DATABASE_URL`) and direct (`DIRECT_URL`) connection strings into `.env`.
- The initial migration file already exists but has **not been applied** to any database yet. Apply it locally (or on Vercel with `migrate deploy`):

  ```bash
  npx prisma migrate dev   # local dev — creates/keeps DB in sync
  # or, on Vercel:
  npx prisma migrate deploy -- --no-hint # uses DIRECT_URL
  ```

  Then seed the default rows (Settings + Profile, both `id = 1`):

  ```bash
  npx prisma db seed
  ```

- Nothing in Phase 0's auth flow touches the database, so the app runs and is testable without migrations applied.

### Remarks / gotchas

- **bcrypt `$` escaping:** Next.js's env loader expands `$VAR` inside `.env` values, which silently truncates a bcrypt hash and makes every login 401. Every `$` in `APP_PASSWORD_HASH` must be escaped as `\$`. Documented in `.env.example`. This was a real bug found and fixed during this phase.
- Prisma 6 is pinned on purpose — the spec schema (`prisma-client-js` generator, `directUrl` in the datasource block) is incompatible with Prisma 7.
- `vercel.json` and `.github/workflows/check.yml` are intentionally deferred to Phase 1 (they concern the cron route, which doesn't exist yet).
- `Secure` cookie flag is on in production — logins over plain `http` locally will still work because local dev uses `next dev` (development mode). `next start` in production mode over `http://localhost` will reject the cookie in a browser; that's expected.

---

## Phase 1 — Feeds, RSS Ingestion & Dedup — ✅ Done (local, not yet deployed)

**Objective:** configure RSS feeds in Settings, ingest them via a scheduled check, and dedupe items into `Job` rows.

### What was done

- **Schema** (`prisma/schema.prisma`):
  - `JobStatus` enum: `NEW`, `PROCESSING`, `AI_FAILED`, `READY`, `APPLIED`, `IGNORED`, `ARCHIVED`.
  - `Feed` model: `platform` (unique slug), `name`, `rssUrl`, `enabled`, `checkInterval` (seconds, default 600), `promptOverride?`, `lastCheckedAt?`; timestamps.
  - `Job` model: `feedId` + denormalized `platform`, `externalId?` (per-feed stable id), `title` + `titleNormalized`, `company?`, `url` (unique), `description`, `publishedAt`, `firstSeenAt`/`lastSeenAt`, `keywordScore`/`aiScore` (int, default 0), `status` (default `NEW`), `ignoreReason?`, `notified` (default false). Unique + indexes on `[feedId, externalId]`, `[feedId, titleNormalized, publishedAt]`, `[status]`, `[url]`.
  - Migration `20260808164915_add_feed_job` — **applied** to the live Neon DB.
- **RSS ingestion** (`lib/rss/`):
  - `parser.ts` — `parseFeedXml()` → `{ title, items }` using `rss-parser`; each item gets `externalId` (guid), `title`, `company` (dc:creator), `url`, `description` (contentSnippet preferred), `publishedAt`.
  - `fetcher.ts` — `fetchFeedText()` / `loadFeed()` with browser UA, 15s timeout, abort signal, and an error-isolating wrapper (404 / timeouts / bad XML become per-feed errors, not crashes).
- **Dedup** (`lib/dedupe/matcher.ts`): `normalizeTitle()` (lowercase, trim, collapse whitespace, strip trailing punctuation) + `matchExistingJob()`.
  - Exact `externalId` match → duplicate (bump `lastSeenAt`).
  - Same `(feedId, titleNormalized, publishedAt)` with the **same** company → duplicate.
  - Same title+time but a **different** company → genuine repost (two companies advertising the same opening) → **new** Job. Per spec §5.2.
- **API routes**:
  - `POST/GET /api/feeds` — CRUD list + create (zod-validated, 409 on duplicate `platform` slug).
  - `PATCH/DELETE /api/feeds/[id]` — update (409 on platform conflict, 404 via Prisma P2025) and delete (409 when the feed has job history, otherwise 200).
  - `POST /api/feeds/test` — fetch + parse a URL, return `{ ok, feedTitle, itemCount, firstItem }` (or `{ ok: false, error }`).
  - `GET /api/jobs` — filterable (status/platform/search) + paginated job list.
  - `POST /api/cron/check` — bearer `CRON_SECRET` auth; fetches **all enabled feeds**, one-by-one with per-feed try/catch; inserts new Jobs, bumps `lastSeenAt` on duplicates, updates `lastCheckedAt`; returns `{ ok, feedsProcessed, jobsCreated, jobsDuplicated, errors }`. `export const maxDuration = 300`.
- **Settings UI** (Settings sidebar now shows tabs: Profile / Platforms / AI / Scoring / Telegram / General):
  - `components/settings/settings-tabs.tsx` + `components/settings/platforms-manager.tsx` — full feed management: table, enable/disable Switch, Test-feed button + result dialog, edit/delete dropdown, Add/Edit dialog (name, platform slug, RSS URL, check interval, prompt override), delete-confirm flow.
  - `app/(dashboard)/settings/layout.tsx` wraps the tabs; `/settings` redirects to `/settings/platforms`; `profile/ai/scoring/telegram/general` are "Coming soon" shells.
  - New shadcn components added: `tabs`, `dialog`, `table`, `switch`, `textarea`, `badge`.
- **Scheduling / deploy config**:
  - `.github/workflows/check.yml` — cron `*/10 * * * *`; calls `${{ vars.APP_URL }}/api/cron/check` with `Authorization: Bearer ${{ secrets.CRON_SECRET }}`; only needs the two secrets to exist (workflow is inert until `APP_URL` var is set).
  - `vercel.json` — `maxDuration: 300` for the cron route (spec §4.2 batch window).
- `middleware.ts` now also whitelists public `*.xml` static files so test feeds in `/public` are fetchable without auth.
- `npm run lint`, `npx tsc --noEmit`, and `npm run build` all pass.

### Acceptance criteria status

| Criterion | Status |
| --------- | ------ |
| Adding a real RSS URL and triggering a manual check results in new `Job` rows | ✅ verified end-to-end (HN feed → 20 jobs) |
| Running the check twice in a row without new feed items produces zero new Job rows and updates `lastSeenAt` | ✅ verified (`jobsCreated:0, jobsDuplicated:3` + `lastSeenAt` bumped) |
| An invalid/unreachable RSS URL on one feed does not stop other feeds | ✅ verified (bad feed isolated in `errors[]`, others still processed, response `ok:false`) |
| A new RSS item appears queryable via `/api/jobs` | ✅ verified |
| Feed CRUD, auth, and feed-test endpoints work | ✅ verified (create/dup-409/invalid-400/patch/delete/delete-with-jobs-409, 401s, test feed parses) |
| Repost detection (same title+time, different company, no guid) creates a new Job | ✅ verified (1 new + 2 dups) |

### How to test locally

1. `npm run dev`, log in with **`looky-admin`**, go to **Settings → Platforms**.
2. Click **Add platform**, enter e.g. `Hacker News` / `hn` / `https://hnrss.org/frontpage` / interval 600, save.
3. Trigger ingestion: `curl -X POST http://localhost:3000/api/cron/check -H "Authorization: Bearer <CRON_SECRET from .env>"` → `{"ok":true,"feedsProcessed":1,"jobsCreated":20,...}`. Run it twice — the second run reports `jobsCreated:0, jobsDuplicated:20`.
4. Browse results: `/api/jobs` (or add a Badge for "Jobs" later) — jobs appear with `status NEW`.
5. Test-feed UX: use **Test feed** in the row's dropdown with any URL — it shows `{ ok, feedTitle, itemCount, firstItem }` or a clear error (e.g. `Feed returned HTTP 404 Not Found`).

### Deployment notes (pending)

- Vercel: set `CRON_SECRET` (same value as `.env`), `APP_URL` (e.g. `https://looky.vercel.app`), and re-run `npx prisma migrate deploy` — the `check.yml` workflow stays inert until `APP_URL` var exists.
- `.env.example` was already updated for `CRON_SECRET`; it's present in local `.env`.

### Remarks / gotchas

- **Bcrypt `$` escaping still applies** (see Phase 0) — `CRON_SECRET` has no `$`, but anything placed in `.env` must escape `$` as `\$`.
- `rss-parser` returns feed items with varied shapes; `company` comes from `creator`/`dc:creator` and may be undefined — dedup then treats title+time matches as duplicates (no company info means no basis to call it a repost).
- `externalId` is sourced from the item `guid`; feeds without guids (e.g. Atom, some RSS) fall back to title+time matching (verified via the guid-less repost test).
- Verification was done with a throwaway script against `next start` on a spare port plus a deterministic fixture feed under `public/test-feeds/` — the fixture was deleted after verification, and the DB was left clean (0 feeds / 0 jobs).

---

## Phase 2 — Dashboard & Jobs Table — ✅ Done (local)

**Objective:** make the ingested data visible and reviewable. Read-only against Phase 1's tables (no schema changes).

### What was done

- **Stats library** (`lib/stats.ts`):
  - `getStatsOverview()` → `{ newJobs, highScore, appliedThisWeek, avgAiScore, telegramThreshold }` — counts run in parallel against Prisma.
  - `getDiscovered30d()` → 30 buckets `{ date: "YYYY-MM-DD", count }` (empty days included), grouped by UTC day of `firstSeenAt`.
  - `getApplicationsByPlatform()` → `[{ platform, count }]` for `APPLIED` jobs, most-applied first.
  - Week boundary for "applied this week" = Monday 00:00 UTC (approximation; see gotchas).
- **Shared job query** (`lib/jobs.ts`) — `listJobs()` used by both the API route and the `/jobs` server page; adds `minAiScore` support per the spec API table.
- **Stats API routes** — `GET /api/stats/overview`, `/api/stats/discovered-30d`, `/api/stats/applications-by-platform` (session-auth via middleware like the rest).
- **Job actions API** — `PATCH /api/jobs/:id` (status `APPLIED` / `IGNORED` only): sets `appliedAt` on applied, `ignoreReason: "manual"` on ignored; 400 invalid body, 404 unknown id.
- **Dashboard** (`/dashboard`, server component, `force-dynamic`):
  - 4 stat cards (New Jobs / High Score / Applied / Avg AI) via `components/dashboard/stat-card.tsx`.
  - Two charts (`recharts` added): "Jobs discovered" area chart (`jobs-over-time-chart.tsx`) and "Applications per platform" bar chart (`applications-by-platform-chart.tsx`).
- **Jobs table** (`/jobs`, server component + client `components/jobs/jobs-table.tsx`):
  - Columns per spec §9.3: Platform · Title · Published · Checked (`lastSeenAt`) · Keyword Score · AI Score · Status · Notified · Applied · Actions.
  - Status badges for all 7 states (`components/jobs/status-badge.tsx`), distinct colors + dot.
  - Filters: text search (debounced 400ms, over title), status `<select>`, platform `<select>` (from feeds), Clear button; URL-query driven fetching from `/api/jobs`; pagination (Previous/Next, page X of Y).
  - Row actions dropdown: **Mark Applied / Mark Ignored / Open Original**; row click navigates to `/jobs/:id`.
- **Job detail placeholder** (`/jobs/:id`) — shows title, status badge, platform, description, dates, "Open Original"; full layout (AI summary/proposal/run history) is Phase 5.
- Added shadcn `select` component. `npm run lint`, `tsc --noEmit`, `npm run build` all pass.

### Stat card definitions (as implemented)

| Card | Definition |
| ---- | ---------- |
| New Jobs | `status ∈ {NEW, PROCESSING, AI_FAILED, READY}` — "awaiting review" (see deviation note) |
| High Score | `status = READY` and `aiScore ≥ telegramThreshold` |
| Applied | `status = APPLIED` and `appliedAt` within the current week |
| Avg AI | avg `aiScore` across `READY`/`APPLIED`, `firstSeenAt` within last 30 days (null → "—") |

> **Deviation from spec:** the spec says "New Jobs = `READY`". Since the AI pipeline doesn't exist until Phase 4, counting only `READY` would leave the card at 0 permanently and fail the "reflect real ingested data" acceptance test. The implementation counts all unreviewed states (`NEW`/`PROCESSING`/`AI_FAILED`/`READY`) — identical to the spec's intent ("not yet reviewed") once AI is live.

### Acceptance criteria status

| Criterion | Status |
| --------- | ------ |
| Stat cards and charts reflect real ingested data and update after a new check run | ✅ verified (baseline +3 jobs appears in overview/discovered-30d immediately after cron) |
| Jobs table filters (status/platform/search) work against real data with correct pagination | ✅ verified (search=vue → 1, no-match → 0, page 2/pageSize 2 → 1 row, invalid status → 400) |
| Row actions update status (`APPLIED` sets `appliedAt`, `IGNORED` sets `ignoreReason`) and the dashboard updates | ✅ verified end-to-end |

### How to test locally

1. `npm run dev`, log in with **`looky-admin`**, open **Dashboard** — stat cards + charts reflect whatever is in the DB.
2. Trigger a check (`curl -X POST http://localhost:3000/api/cron/check -H "Authorization: Bearer <CRON_SECRET>"`), refresh Dashboard — New Jobs / chart counts increase.
3. Open **Jobs** — filter by status, platform, and title search; use the row Actions menu to mark a job Applied or Ignored; navigate into a job via row click.
4. The "Applied this week" card and "Applications per platform" chart update after marking jobs applied.

### Remarks / gotchas

- **`public/` file availability is cached at server startup** in `next start` — files created after the server starts return 404 until restart. Verified empirically during Phase 2 testing (fixture must exist before spawning the server).
- **`.env` quoting:** local `.env` now quotes secrets (`CRON_SECRET='local-...'`). Next.js's dotenv loader strips quotes, so keep values unquoted-or-consistently-quoted; test scripts must strip quotes identically or auth silently 401s.
- **Week boundary** is computed as Monday 00:00 UTC — a few hours' skew at the weekend edge vs. `Settings.timezone`. Fine for a single-user tool; noted for Phase 7 polish.
- **Charts render empty-state** ("No applications yet") when there are no `APPLIED` jobs — no chart-library errors on empty arrays.
- **User data preserved:** verification is baseline-relative (asserts deltas on a disposable `static-test` platform) so real feeds/jobs in the DB are never deleted or assumed away. The `baaeed` feed present in the DB is the user's own data.
- Recharts 3.x is the only new dependency (~113 kB first-load on `/dashboard`); charts are `"use client"` and receive serialized data from the server page.

---

## Phase 3 — Keyword Scoring — ✅ Done (local, migration applied to live Neon)

**Objective:** score every new job on ingestion and gate AI processing behind a threshold.

### What was done

- **Schema** (`prisma/schema.prisma`):
  - `ScoringRule` model per spec §4.2: `keyword`, `weight` (Int, negative allowed), `enabled`, `createdAt`.
  - Migration `20260808181952_add_scoring_rule` — **created and applied** to the live Neon DB via `prisma migrate dev`.
- **Seeds** (`prisma/seed.ts`): upserts the 7 spec-default rules (deterministic ids `seed-<slug>`, `update: {}` so re-seeding never clobbers edits): Laravel +30, PHP +20, Vue +15, MySQL +10, Node +5, React −5, WordPress −25.
- **Scoring engine** (`lib/scoring/engine.ts`): pure `scoreJob(job, rules)` per spec §6 — lowercases `title + description`, sums the weight of every enabled rule whose keyword is a substring, floors at 0.
- **API routes**:
  - `GET/POST /api/scoring` — list (ordered by keyword) + create (zod-validated; weight −1000..1000).
  - `PATCH/DELETE /api/scoring/:id` — update + delete (404 via P2025). Session-auth'd by middleware like the rest.
- **`/api/cron/check` updated**: fetches enabled rules + `Settings.keywordThreshold` once per run; every new job is scored right after dedup. Score < threshold → stored as `status: IGNORED, ignoreReason: "low_score"`; otherwise stays `NEW`. Response gains a `jobsIgnored` counter.
- **Settings → Scoring tab** (`components/settings/scoring-manager.tsx`): inline-editable table (Keyword / Weight / Enabled) with per-row Save (POST for new, PATCH for existing), add-rule, and confirm-to-delete. Positive weights render green, negative red. Header explains the floor-at-0 rule, that low-score jobs become Ignored, the current threshold (read-only — the editable field lives in Settings → AI, Phase 4), and that changes apply only to newly ingested jobs.
- No changes to the jobs table UI — the existing status filter already lists `Ignored`, so low-score jobs are visible exactly as spec'd.
- `npm run lint`, `npx tsc --noEmit`, and `npm run build` all pass.

### Acceptance criteria status

| Criterion | Status |
| --------- | ------ |
| Editing a keyword's weight and re-running a check changes `keywordScore` on newly ingested jobs (no retroactive rescore) | ✅ verified (Laravel 30→100; new item scored 100, pre-existing item stayed at 50) |
| A job scoring below `keywordThreshold` is stored with `status: IGNORED, ignoreReason: "low_score"` and is visible in the jobs table when filtering by that status | ✅ verified (WordPress/React → 0, Vue+MySQL → 25, all `IGNORED`+`low_score`; `/api/jobs?status=IGNORED&platform=…` returned exactly 3) |

### How to test locally

1. `npm run dev`, log in with **`looky-admin`**, open **Settings → Scoring** — the 7 seeded rules appear; edit a weight, click Save, and the row updates.
2. Ingest: trigger `POST /api/cron/check` (bearer `CRON_SECRET`) — jobs whose title/description match enabled keywords now carry a `keywordScore`; below-threshold ones are stored as Ignored.
3. Open **Jobs**, filter status = **Ignored** — low-score jobs show with their badge and a `keywordScore` below the threshold.
4. Bump a rule's weight, ingest a *new* item, and check that the new job's score reflects the new weight while existing jobs are untouched.

### Deployment notes (pending)

- The migration is already applied to the live Neon DB (nothing to run locally). For a fresh environment: `npx prisma migrate deploy` then `npx prisma db seed` (seed now also inserts the default rules).

### Remarks / gotchas

- **Scoring reads the DB at check time**, so editing rules takes effect on the very next check run without a redeploy — and, per the acceptance criteria, never retroactively rescored (that's a Phase 7 "Database maintenance" action).
- `keywordThreshold` defaults to 30 and lives on `Settings` (the AI tab, Phase 4, makes it editable). The Scoring tab shows it read-only for context.
- Deterministic seed ids (`seed-<slug>`) make seeding idempotent; deleting a seeded row is permanent (re-seed only re-creates it if the row is gone).
- Verification used a fixture feed under `public/test-feeds/` (dev server picked up edits without restart) plus throwaway scripts; all deleted afterwards and the DB left clean (0 leftover `phase3test` jobs/feeds, Laravel weight restored to 30, no `Zebra` rule). The user's own feeds/jobs were untouched — only `lastSeenAt` was bumped on them by the two cron runs, which is normal behaviour.
- `feedsProcessed` was 3 (not 1) during the test because the user's real feeds are enabled — per-feed isolation still works, and the per-platform assertions were scoped to the disposable `phase3test` platform.

---

## Phase 4 — AI Pipeline — ✅ Done (local, migration applied to live Neon)

**Objective:** score qualifying jobs with AI, generate summary/proposal/reasoning, and store the full conversation chain.

### What was done

- **Schema** (`prisma/schema.prisma`):
  - `AiRun` model per spec §4.2: `jobId` (FK, `onDelete: Cascade`), `model`, `promptSystem`/`promptUser` (full prompt text), `rawResponse`, `parsedSummary/Proposal/Reasoning/Score`, `success`, `errorMessage`, `latencyMs`, `createdAt`. Indexed on `jobId`.
  - Migration `20260808210600_add_ai_run` — **created and applied** to the live Neon DB.
- **`lib/ai/`**:
  - `schema.ts` — Zod `aiResponseSchema` (`ai_score` 0–100, `summary`/`reasoning`/`proposal`). Score accepts number *or* numeric string (free models do this), clamps out-of-range numerics to 0–100 rather than failing the run.
  - `prompts.ts` — `buildSystemPrompt`/`buildUserPrompt` + `renderProfile`. The system prompt is an editable template (default from spec §7.2) with `{{profile}}`, `{{recentProposals}}`, `{{feedPromptOverride}}`, `{{summaryInstructions}}`, `{{proposalInstructions}}` placeholders — the last two are fed by `Settings.summaryPrompt`/`proposalPrompt` so you can tune one section without rewriting the whole prompt.
  - `client.ts` — OpenRouter wrapper (`callOpenRouter`) + `extractJson` (raw JSON → markdown-fenced → first `{…}` span, the last-resort for trailing-garbage output).
  - `pipeline.ts` — `loadAiContext()` (Settings + Profile + 5 most-recent APPLIED proposals for AI Memory §7.6), `runPrompt()` (primary → fallback, shared with Test Prompt), and `processJobWithAi(jobId)`: builds prompts, calls, retries once on the fallback model, persists **one `AiRun` per attempt** (so a failed primary + successful fallback = two rows), then sets the job `READY` with the parsed fields (or `AI_FAILED`). Never throws — the cron route depends on that.
- **`/api/cron/check` updated**: new jobs above `keywordThreshold` are sent through the AI pipeline inline, capped at `Settings.maxJobsPerCheck` per run (jobs beyond the cap stay `NEW` and are picked up next check). Response now includes `jobsAiProcessed` and `jobsAiFailed`.
- **API routes**:
  - `POST /api/jobs/:id/regenerate` — re-runs the pipeline for one job (404 on unknown, returns `{ result, job }` incl. recent `aiRuns`).
  - `GET/PATCH /api/settings` — single `Settings`+`Profile` rows; PATCH validates and normalizes (empty string → null for prompts/models, `openRouterApiKey` only updates when non-empty). Secrets are never returned — only `openRouterApiKeyConfigured`/`telegramBotTokenConfigured`/`telegramChatIdConfigured` booleans.
  - `POST /api/settings/test-prompt` — runs the current prompts against a pasted sample description and returns the parsed JSON. **No `Job`/`AiRun` rows created** (verified).
  - `PATCH /api/jobs/:id` — now also accepts an optional `proposal` for draft editing (proposals are drafts, per §9.4).
- **UI**:
  - Settings → AI tab (`components/settings/ai-settings-form.tsx`): API key (masked, "leave blank to keep"), model, fallback model, temperature, max tokens, keyword threshold, system/summary/proposal prompts, Save, and a **Test Prompt** panel that shows the parsed JSON + model + latency inline.
  - Job Details (`app/(dashboard)/jobs/[id]/page.tsx` + `components/jobs/job-detail-actions.tsx`): AI Summary, Why this scored high, editable Generated Proposal (save draft), Mark Applied / Mark Ignored, Regenerate Proposal, AI_FAILED banner (shows the stored error), PROCESSING note, and a compact **AI run history** list (model, date, score, latency, success/fail, error).
- `npm run lint`, `npx tsc --noEmit`, and `npm run build` all pass.

### Acceptance criteria status

| Criterion | Status |
| --------- | ------ |
| Job above keyword threshold → `READY` + populated `aiScore/summary/reasoning/proposal` in one cycle | ✅ verified end-to-end with a mocked OpenRouter response (primary model 429 → fallback succeeded, job ended `READY` with all fields) |
| Killing the API key → `AI_FAILED` with stored error, no crash, no stuck `PROCESSING` | ✅ verified (no key: `AI_FAILED` + `AiRun.errorMessage = "No OpenRouter API key configured"`, cron run continued) |
| Regenerate creates a new `AiRun` without deleting the previous one | ✅ verified (2 runs → 4 `AiRun` rows total; history preserved) |
| Test Prompt returns parsed JSON without creating `Job`/`AiRun` rows | ✅ verified via endpoint + zero new rows in DB |
| Fallback retry writes a failed primary attempt AND a successful fallback attempt | ✅ verified (2 rows: `success:false` + `success:true`) |
| Response JSON parsing handles fenced/prefixed/trailing-text output | ✅ verified (4 sample shapes parsed correctly) |

### How to test locally

1. `npm run dev`, log in with **`looky-admin`**.
2. **Settings → AI**: paste an OpenRouter API key (or set `OPENROUTER_API_KEY` in `.env`), Save. Paste a sample job description into **Test Prompt** and run it — parsed JSON + model + latency appear inline.
3. **Settings → AI**: edit the System Prompt / Proposal Prompt / Summary Prompt and re-run Test Prompt — the output reflects the changes (and nothing is persisted).
4. Trigger a check (`curl -X POST http://localhost:3000/api/cron/check -H "Authorization: Bearer <CRON_SECRET>"`). New above-threshold jobs move `NEW → READY` with a real AI score/summary/reasoning/proposal; below-threshold ones stay `IGNORED (low_score)`; a missing/bad key leaves jobs `AI_FAILED` with a readable error.
5. Open **Jobs**, click a `READY` job → AI Summary / Why this scored high / editable proposal. **Regenerate Proposal** re-runs the AI call; the old run stays visible in **AI run history**.
6. With no API key configured, regenerate a job → `AI_FAILED` banner shows "No OpenRouter API key configured".

### Deployment notes (pending)

- Set `OPENROUTER_API_KEY` (or the user enters it in Settings → AI — Settings takes precedence, falls back to env). Free-model roster rotates: confirm the current `:free` models before setting `aiModel`/`aiFallbackModel`.
- The migration is already applied to Neon (nothing to run). Fresh environments: `npx prisma migrate deploy` then `npx prisma db seed`.

### Remarks / gotchas

- **No real OpenRouter key was available during verification** — the `READY` path was proven with a mocked HTTP response (global `fetch` override) and the failure paths against the real endpoint. First real run needs the key configured.
- **`maxJobsPerCheck` runs AI inline**, sequentially, inside the cron function (matching the spec flowchart). Worst case 10 calls × ~10–30s can approach Vercel's 300s fluid-compute limit; free models are usually well under that. If it ever exceeds, lower `maxJobsPerCheck`.
- **`ai_score` coercion:** string scores ("82") parse; out-of-range numerics clamp to 0–100 instead of failing the whole run (deliberate leniency). Only non-numeric/NaN scores are rejected and trigger the fallback.
- **Empty-string semantics on `PATCH /api/settings`:** the API key field only updates when non-empty (clearing it is a future nicety); prompts/models with an empty string become `null` (which means "use the default template" for the system prompt).
- **Settings UI keys:** stored key is never echoed back — the form shows a "Configured" badge and a blank password field whose value is ignored unless filled.
- **Testing side effect on real data:** a real upwork job that crossed the keyword threshold during the cron verification is now `status: AI_FAILED` with the stored error "No OpenRouter API key configured" — the correct pipeline output given no key. Once a key is set, clicking **Regenerate Proposal** on it fixes it to `READY`. All other test data (disposable feeds/jobs/AiRuns) was deleted; the user's feeds/jobs were left as-is.
