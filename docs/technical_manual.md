# Looky — Technical & Engineering Manual

This is the engineering handoff doc. Read this first; it explains how the whole app works so you can change it safely. The product-level spec lives in [architecture_development_specification.md](architecture_development_specification.md) (partially superseded — see [pipeline_v2_notify_first.md](pipeline_v2_notify_first.md)), the build history/gotchas in [roadmap_progress.md](roadmap_progress.md), and the user-facing manual in [user_manual.md](user_manual.md).

## 1. What this app is

A single-user, self-hosted job-discovery assistant. It polls six platform sources (RSS feeds, public APIs, one scraper), dedupes new listings, scores them with keyword rules, and stores them: above the platform's notify threshold the owner gets a Telegram ping immediately and the job waits as `NEW`; below it the job is stored `IGNORED` without ceremony. **No AI runs at ingest** (pipeline v2). When the owner opens a job worth pursuing, they generate a proposal on demand with a free OpenRouter model, refine it conversationally, then apply manually on the platform.

**Design principles:** zero recurring cost (all free tiers), the Job Details page is the product, the machine notifies but the human decides, and every job's status tells you exactly where it is in the pipeline.

## 2. Stack

- **Next.js 15.5 (App Router, TypeScript)** — React 19, Tailwind CSS v4, shadcn/ui (Nova preset), `lucide-react` icons, `recharts` charts.
- **Prisma 7.9** (`@prisma/client` + `@prisma/adapter-pg` + `pg`) against **Neon PostgreSQL**, configured via `prisma.config.ts` (datasource `url = env("DATABASE_URL")`, migrations + seed paths there). The runtime client uses the **PrismaPg driver adapter** (`lib/db/prisma.ts`); schema `generator client { provider = "prisma-client-js" }` is still present.
- **iron-session** — signed httpOnly cookie session (30 days). **bcryptjs** password check. **zod** v4 for all request validation.
- **rss-parser** for feeds, **OpenRouter API** for on-demand proposals, **Telegram Bot API** for notifications.
- **Scheduler:** GitHub Actions workflow calls the check endpoint hourly (`0 * * * *`, plus `workflow_dispatch`).
- **Hosting:** Vercel (serverless).

## 3. Folder structure (what lives where)

```text
app/
  layout.tsx                       # root layout — reads Settings.darkMode, renders .dark class
  login/page.tsx                   # password login (client component)
  (dashboard)/layout.tsx           # auth-gated shell: sidebar + header
  (dashboard)/dashboard/           # stat cards + charts
  (dashboard)/jobs/page.tsx        # jobs table (server fetch, then client table)
  (dashboard)/jobs/[platform]/[id]/page.tsx   # job detail + proposal panel
  (dashboard)/docs/page.tsx        # in-app "how it works" (statuses/pipeline)
  (dashboard)/settings/            # tab shell + profile/thresholds/ai/scoring/telegram/general
  api/                             # one route.ts per endpoint (see §7)
components/
  ui/                              # shadcn primitives
  app-sidebar.tsx                  # nav + DarkModeToggle + logout
  dark-mode-toggle.tsx             # client toggle that flips <html class> and PATCHes /api/settings
  dashboard/, jobs/, settings/     # feature components (incl. jobs/proposal-panel.tsx, settings/proposal-models-manager.tsx)
lib/
  auth/       session.ts + password.ts
  db/prisma.ts                     # PrismaClient singleton with PrismaPg adapter
  rss/        fetcher.ts + parser.ts         → normalized RssItem[] (Baaeed + WWR)
  remotive/ remoteok/ himalayas/ mostaql/ fetcher.ts   → per-platform API/scraper items
  platforms/  types.ts (PlatformSlug, thresholdFor) · dedupe.ts (matchExisting<Platform>Job) · freshness.ts (per-platform listing-age ceiling)
  dedupe/     matcher.ts                  → normalizeTitle() shared by platform dedupe
  scoring/    engine.ts                   → pure scoreJob()
  ai/         client.ts (callOpenRouter, plain-text) · prompts.ts (system template + renderProfile) · proposal.ts (generateProposal)
  telegram/   client.ts (resolveTelegramConfig/send) · formatter.ts (MarkdownV2) · notify.ts (maybeNotifyJob)
  jobs.ts     findJob/updateJob/listJobs/countJobs/serializeJob — platform dispatch helpers
  stats.ts    dashboard aggregations
  archive.ts  runRetentionArchive()
  utils.ts    cn() helper
middleware.ts    # session gate; allows /login, /api/auth/*, /api/cron/*
prisma/schema.prisma + prisma/seed.ts   # source of truth + bootstrap data
.github/workflows/check.yml      # the only scheduler
```

## 4. Data model (prisma/schema.prisma)

Single-user → **one row each** for `Settings` and `Profile` (`id = 1`). Jobs live in **per-platform tables** sharing one shape; everything downstream keys off the `platform` slug.

| Model | Purpose | Key fields / notes |
| ----- | ------- | ------------------ |
| `Settings` (id=1) | All app config | AI (`openRouterApiKey`, aiTemperature, aiMaxTokens, systemPrompt, proposalPrompt), Telegram (token, chatId), General (timezone, historyRetentionDays, darkMode), six `<platform>Threshold` columns (default 30), `remotiveLastFetchedAt` rate-limit guard. **Settings row overrides code defaults everywhere** — check it before changing defaults. |
| `Profile` (id=1) | The owner's CV | aboutMe, careerSummary, education/experience/projects/languages (JSON arrays), skills (JSON string[]), github/portfolio/linkedin, proposalStyle. Injected into the proposal system prompt. |
| `Feed` | RSS registry (Baaeed + WWR only) | `platform` unique slug; `rssUrl`; `enabled`; `promptOverride` reserved in the prompt template's `{{feedPromptOverride}}`. |
| `<Platform>Job` ×6 (`baaeed_jobs`, `wwr_jobs`, `remotive_jobs`, `remoteok_jobs`, `himalayas_jobs`, `mostaql_jobs`) | A listing | Shared shape: `titleNormalized` (dedup), `keywordScore` (rule-based, computed at ingest), `proposal` (current draft), `status`, `ignoreReason` (`low_score`\|`manual`), `notified`, `appliedAt`, `viewedAt`, `firstSeenAt`/`lastSeenAt`. Platform-specific extras (WWR region/skills, Mostaql budget/bids, Remote OK salary range…) feed scoring context and the proposal prompt. |
| `ProposalMessage` | Conversation audit trail per job | `jobId` + `platform` (plain indexed pair, no cross-table FK), `role` user/assistant, assistant rows carry model/success/errorMessage/latencyMs. Replaces the old `AiRun`. |
| `ProposalModel` | Free OpenRouter models offered in the picker | `model` unique slug, `enabled` toggle. Seeded defaults; managed from Settings → Proposal Models or `/api/settings/models`. |
| `ScoringRule` | Keyword weights (global, shared by all platforms) | `weight` can be negative. Seeded with fixed ids (`seed-laravel`, …) so re-seeding never clobbers edits (`update: {}`). |

```text
enum JobStatus { NEW APPLIED IGNORED ARCHIVED }
```

**Status semantics:** `NEW` passed its platform threshold, waiting for review (may or may not have been notified); `APPLIED` owner decision (`appliedAt` set); `IGNORED` below threshold at ingest (auto, reason `low_score`) or ignored manually; `ARCHIVED` past retention window, hidden from default views. Notification state lives solely on the `notified` flag — not on status.

## 5. The core pipeline (app/api/cron/check/route.ts)

GitHub Actions POSTs hourly with `Authorization: Bearer $CRON_SECRET`. Six pipelines run sequentially and independently (Baaeed, WWR, Remotive, Remote OK, Himalayas, Mostaql) — one platform's failure never stops the others. Per item:

1. Fetch from the platform source (RSS via rss-parser, public JSON APIs, or the Mostaql HTML scraper) → normalized item.
2. Dedupe against that platform's table via `matchExisting<Platform>Job()` (`externalId` first, then normalized title + published date). Duplicate → bump `lastSeenAt`, skip.
3. Freshness gate: listings older than the platform's ceiling are skipped (`jobsStaleSkipped`).
4. New → `scoreJob()` (global keyword rules) → below `thresholdFor(settings, platform)` → store `IGNORED/low_score`; else store `NEW`.
5. Immediately after storing an above-threshold job: `maybeNotifyJob(jobId, platform)` fires Telegram (no AI involved).

After all pipelines, a **backfill sweep** re-checks every platform for `notified=false` jobs with `keywordScore ≥ threshold` (statuses `NEW/APPLIED`, oldest first, take 5 per platform) — covers sends that failed and released their claim, credentials configured after ingest, and thresholds lowered after jobs were stored. `maybeNotifyJob`'s atomic claim keeps this exactly-once.

Response JSON: `{ok, feedsProcessed, platformsProcessed, jobsCreated, jobsDuplicated, jobsStaleSkipped, jobsIgnored, jobsNotified, jobsBackfilled, errors}` where `errors[]` entries carry `{platform, source, error}`.

### 5.1 Dedup (lib/platforms/dedupe.ts + lib/dedupe/matcher.ts)

Title normalization (`normalizeTitle`): lowercase, trim, collapse whitespace, strip trailing punctuation → `titleNormalized`. Match order: `(externalId)` when the source provides one, else `(titleNormalized, publishedAt)` exact UTC; same title+time but different company = genuine repost = new job. Dedup is per-platform only (cross-platform dedup is post-MVP).

### 5.2 Keyword scoring (lib/scoring/engine.ts)

Pure function: lowercase title+description, sum weights of enabled global rules whose keyword is a substring, floor at 0 (negatives can't push below zero). No external calls. Runs synchronously on every new item — it is the only score in v2.

### 5.3 Proposals on demand (lib/ai/) — supersedes the old ingest-time AI pipeline

Nothing AI-related happens at ingest. When the user clicks Generate on a job page, `POST /api/jobs/[platform]/[id]/proposal` → `generateProposal()`:

1. `findJob(platform, id)` + `buildPromptJob()` assemble title/description/keywordScore plus a platform-specific context block (WWR region/skills, Remotive salary/location, Himalayas timezone/salary, Mostaql budget/bids, Remote OK tags/salary).
2. `loadProposalContext()` loads Settings + Profile + **AI Memory** (the 5 most recent `APPLIED` proposals across all platforms) + resolves the API key (Settings wins over `OPENROUTER_API_KEY` env).
3. `resolveProposalModel(requested?)`: explicit pick validated against enabled `ProposalModel` rows; no pick → oldest enabled model; none at all → built-in default `openai/gpt-oss-20b:free`.
4. The stored thread (`ProposalMessage` rows for this jobId+platform, failed assistant rows excluded) is replayed after an invisible context block that re-injects the listing every turn, so the thread itself stays human-readable.
5. Empty message on a fresh thread → "Write a proposal for this job."; on an existing thread → "Rewrite the proposal.". Custom messages pass through verbatim.
6. Every turn is persisted: user message first, then the assistant answer (`success=true`, model, latencyMs) or a failure row (`success=false`, errorMessage). On success `job.proposal` is refreshed; **a failed turn never destroys an existing draft**, and APPLIED/ARCHIVED statuses are preserved. Never throws — callers render the error.

Prompts (`prompts.ts`): `buildSystemPrompt()` fills the editable template (Settings.systemPrompt or default) with `{{profile}}`, `{{recentProposals}}`, `{{feedPromptOverride}}`, `{{proposalInstructions}}` (Settings.proposalPrompt overrides just that block). The language rule (mirror EN/FR/AR posting language) is baked into the default template. Output is plain text — there is no JSON parsing anywhere anymore.

**Free-tier reality:** OpenRouter `:free` slugs rotate/die. Dead model → failed assistant row with the 404 message. The fix is managing the roster in **Settings → Proposal Models** (`/api/settings/models`) — DB wins over seed/code defaults.

### 5.4 Telegram (lib/telegram/notify.ts)

`maybeNotifyJob(jobId, platform)` skips when: already `notified`, `ARCHIVED`, `keywordScore < threshold`, or no credentials resolved (Settings or `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID`). Then **atomically claims** via `updateMany({notified: false → true})` so concurrent checks can't double-send. On send failure it releases the claim so the next check retries — nothing is silently dropped. Message is MarkdownV2 — `formatter.ts` escapes every literal char (Telegram 400s on the first unescaped `.` `-` `(` `)`, …), URLs only escape `)` and `\`. The "Open in Looky" link uses `NEXT_PUBLIC_APP_URL` (fallback `APP_URL`, then `localhost:3000`). `/api/telegram/test` sends a synthetic test message.

### 5.5 Retention/archiving (lib/archive.ts + POST /api/maintenance/archive)

`runRetentionArchive()` archives jobs with `lastSeenAt` older than `historyRetentionDays` (null = keep forever). `APPLIED` jobs are never archived (they're application history, feed AI Memory, and drive dashboard stats); only NEW/IGNORED age out. Manual, session-authenticated only — also triggerable from Settings → General ("Run maintenance").

## 6. Auth (middleware.ts + lib/auth)

- `POST /api/auth/login` compares bcrypt (`APP_PASSWORD_HASH`) with a fixed 500ms delay on every attempt; success sets an iron-session cookie `looky-session`, 30 days, httpOnly, `Secure` in prod.
- `middleware.ts` protects everything except `/login`, `/api/auth/*`, `/api/cron/*`, static files. Protected API routes without a session get 401; pages redirect to `/login`. `/api/cron/*` and `/api/auth/login` do their own auth (bearer token / password).
- **Environment gotcha (critical):** Next's local env loader expands `$VAR`, which truncates the bcrypt hash → login 401s. Local `.env` must escape every `$` as `\$`. On Vercel env vars are injected verbatim (raw hash, no backslashes/quotes). See the environments table in roadmap_progress.md — keep them byte-for-byte consistent.

## 7. API surface (all under /api; session-protected except auth/cron)

| Route | Methods | Notes |
| ----- | ------- | ----- |
| `/api/auth/login`, `/api/auth/logout` | POST | login: `{password}` |
| `/api/cron/check` | POST | `Bearer $CRON_SECRET`, not session. Runs all six pipelines + backfill. |
| `/api/jobs` | GET | Query: `platform` (**required**), optional `status, minScore, search, publishedAfter, page, pageSize`. **Excludes ARCHIVED unless `status=ARCHIVED`**; applies each platform's freshness ceiling (lib/jobs.ts). Returns serialized `{jobs, total, page, pageSize}`. |
| `/api/jobs/[platform]/[id]` | PATCH | `{status?: APPLIED\|IGNORED}` (sets appliedAt/ignoreReason) and/or `{proposal}` draft edit. |
| `/api/jobs/[platform]/[id]/proposal` | POST | `{message?, model?}` → one conversational turn (§5.3). Empty thread = initial generation; existing thread = refinement. |
| `/api/feeds`, `/api/feeds/:id`, `/api/feeds/test` | CRUD + POST | Baaeed/WWR RSS registry. `platform` must be lowercase slug; dup platform → 409; delete blocked with jobs → 409. Test parses a URL live without saving. |
| `/api/scoring`, `/api/scoring/:id` | CRUD | Global keyword rules, weight −1000..1000. |
| `/api/settings` | GET, PATCH | GET returns Settings + Profile. **Secrets never returned** — only `openRouterApiKeyConfigured` / `telegramBotTokenConfigured` / `telegramChatIdConfigured` booleans. PATCH semantics: non-empty API key = set, empty/absent = keep; prompts/telegram fields empty string = clear to null. |
| `/api/settings/models` | GET, POST, PATCH, DELETE | Manage `ProposalModel` rows. POST `{model}` (slug regex, dup → 409); PATCH `{id, enabled}`; DELETE `?id=`. |
| `/api/settings/test-prompt` | POST | `{sampleDescription, model?}` runs the current proposal prompts against pasted text, returns raw output + model + latencyMs, writes nothing. |
| `/api/profile` | PATCH | Partial upsert; empty strings/rows normalized to null. |
| `/api/telegram/test` | POST | Sends a test notification, writes nothing. |
| `/api/stats/overview`, `/api/stats/discovered-30d`, `/api/stats/applications-by-platform` | GET | Dashboard data. Overview: `newJobs` (status NEW), `notified` (notified ∧ score ≥ threshold), `appliedThisWeek`, per-platform thresholds. |
| `/api/maintenance/archive` | POST | Manual retention trigger. |

Conventions: zod validation on every body/query, first issue message on 400, `P2025` caught for 404s, `dynamic = "force-dynamic"` on all routes.

## 8. UI conventions

- **Pages are async server components** that fetch via Prisma directly and pass serialized props to client components; `export const dynamic = "force-dynamic"` on data pages (dates → ISO strings before crossing to client).
- **Client components** (`"use client"`) do all mutations via `fetch` to the API above and `router.refresh()` to re-fetch server data. Examples: `jobs-table.tsx`, `proposal-panel.tsx`, all `settings/*-form*.tsx` and `settings/proposal-models-manager.tsx`.
- **Job detail page** shows the listing, keyword score badge, notified flag, editable proposal draft + Save + Mark Applied/Ignored, and the `ProposalPanel` (model picker over enabled ProposalModel rows, custom-message box, thread view, reply input).
- **Settings tabs** are separate routes under `/settings/:tab` (tab shell with Link-based triggers). Each tab page reads the Settings row and renders a client form that PATCHes `/api/settings` (or `/api/profile`, or `/api/settings/models`). "Leave blank to keep" pattern for secrets.
- **Dark mode:** root layout reads `Settings.darkMode` and renders `.dark` on `<html>` (async layout, `force-dynamic`). Client toggles flip the class immediately and PATCH `/api/settings`.
- shadcn/ui + `cn()` from `lib/utils.ts`. Icons from `lucide-react`.

## 9. Configuration & deployment

- **Settings row beats env vars beats code defaults.** API key, Telegram credentials, thresholds, temperature/tokens, retention — if the `Settings` row has a value it wins. Check the DB row before "fixing" defaults in code.
- **Env vars** (see .env.example + roadmap_progress.md environments table): `DATABASE_URL` (Neon, used by runtime + `prisma migrate` + seed via prisma.config.ts — `DIRECT_URL` is documented but **not referenced anywhere in code**), `APP_PASSWORD_HASH`, `SESSION_SECRET`, `CRON_SECRET`, `OPENROUTER_API_KEY` (bootstrap; Settings can override), `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID` (bootstrap), `NEXT_PUBLIC_APP_URL` (deep links). `CRON_SECRET` must match across local/Vercel/GitHub Actions exactly.
- **Neon:** the app runs on a single `DATABASE_URL` (Neon pooled string works for runtime, migrate, and seed).
- **Deploy:** push to `main` → Vercel auto-deploys. Vercel needs `"postinstall": "prisma generate"` (already set) or the build fails on missing Prisma exports. Fresh env: `npx prisma migrate deploy && npx prisma db seed`.
- **Scheduler:** `.github/workflows/check.yml` (hourly `0 * * * *` UTC, `workflow_dispatch`). Only picked up once on the default branch. Uses `vars.APP_URL` + `secrets.CRON_SECRET`.

## 10. Verification & code quality

- Commands: `npm run lint` (eslint), `npx tsc --noEmit`, `npm run build`. All must pass before considering work done.
- Local testing: `npm install` → `npm run dev` → log in → `curl -X POST http://localhost:3000/api/cron/check -H "Authorization: Bearer <CRON_SECRET>"`.
- Don't add comments unless the surrounding code style calls for them; the codebase uses explanatory doc-comments at module/function level, not line noise.
