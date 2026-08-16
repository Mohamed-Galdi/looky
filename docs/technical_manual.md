# Looky — Technical & Engineering Manual

This is the engineering handoff doc. Read this first; it explains how the whole app works so you can change it safely. The product-level spec lives in [architecture_development_specification.md](architecture_development_specification.md), the build history/gotchas in [roadmap_progress.md](roadmap_progress.md), and the user-facing manual in [user_manual.md](user_manual.md).

## 1. What this app is

A single-user, self-hosted job-discovery assistant. It polls RSS feeds from freelance platforms, dedupes new listings, scores them with keyword rules, AI-scores the survivors via OpenRouter (free models), writes a draft proposal, and pings the owner on Telegram when something scores high. The owner applies manually — the app just curates.

**Design principles (from the spec):** zero recurring cost (all free tiers), the Job Details page is the product, nothing is thrown away (full AI audit trail per attempt), and every job's status tells you exactly where it is in the pipeline.

## 2. Stack

- **Next.js 15.5 (App Router, TypeScript)** — React 19, Tailwind CSS v4, shadcn/ui (Nova preset), `lucide-react` icons, `recharts` charts.
- **Prisma 7.9** (`@prisma/client` + `@prisma/adapter-pg` + `pg`) against **Neon PostgreSQL**, configured via `prisma.config.ts` (datasource `url = env("DATABASE_URL")`, migrations + seed paths there). The runtime client uses the **PrismaPg driver adapter** (`lib/db/prisma.ts`); schema `generator client { provider = "prisma-client-js" }` is still present. Note: the older docs say "Prisma 6 pinned" — that predates the Prisma 7 migration (commit "Fix Prisma 7 seed"), the installed version is 7.9.1.
- **iron-session** — signed httpOnly cookie session (30 days). **bcryptjs** password check. **zod** v4 for all request validation.
- **rss-parser** for feeds, **OpenRouter API** for AI, **Telegram Bot API** for notifications.
- **Scheduler:** GitHub Actions workflow calls the check endpoint on a cron (`*/10`).
- **Hosting:** Vercel (serverless, maxDuration 300s on the cron route).

## 3. Folder structure (what lives where)

```text
app/
  layout.tsx                 # root layout — reads Settings.darkMode, renders .dark class
  login/page.tsx             # password login (client component)
  (dashboard)/layout.tsx     # auth-gated shell: sidebar + header
  (dashboard)/dashboard/     # stat cards + charts
  (dashboard)/jobs/page.tsx  # jobs table (server fetch, then client table)
  (dashboard)/jobs/[id]/     # job detail page
  (dashboard)/settings/      # tab shell + one page per tab (profile/platforms/ai/scoring/telegram/general)
  api/                       # one route.ts per endpoint (see §7)
components/
  ui/                        # shadcn primitives
  app-sidebar.tsx            # nav + DarkModeToggle + logout
  dark-mode-toggle.tsx       # client toggle that flips <html class> and PATCHes /api/settings
  dashboard/, jobs/, settings/   # feature components
lib/
  auth/       session.ts + password.ts
  db/prisma.ts               # PrismaClient singleton with PrismaPg adapter
  rss/        fetcher.ts + parser.ts     → normalized RssItem[]
  dedupe/     matcher.ts                  → matchExistingJob()
  scoring/    engine.ts                   → pure scoreJob()
  ai/         client.ts (OpenRouter+extractJson) · schema.ts (zod) · prompts.ts (template+render) · pipeline.ts (orchestration)
  telegram/   client.ts (send) · formatter.ts (MarkdownV2) · notify.ts (maybeNotifyJob)
  jobs.ts     shared listJobs() used by API + /jobs page
  stats.ts    dashboard aggregations
  archive.ts  runRetentionArchive() (Phase 7)
  utils.ts    cn() helper
middleware.ts    # session gate; allows /login, /api/auth/*, /api/cron/*
prisma/schema.prisma  # source of truth (below)
vercel.json          # maxDuration 300 for the cron route
.github/workflows/check.yml  # the only scheduler
```

## 4. Data model (prisma/schema.prisma)

Single-user → **one row each** for `Settings` and `Profile` (`id = 1`). Everything else is a table.

| Model | Purpose | Key fields / notes |
| ----- | ------- | ------------------ |
| `Settings` (id=1) | All app config | AI (key, models, temp, tokens, prompts, keywordThreshold), Telegram (token, chatId, threshold), General (timezone, maxJobsPerCheck, historyRetentionDays, darkMode). **Settings row overrides code defaults everywhere** — check it before changing model defaults. |
| `Profile` (id=1) | The owner's CV | aboutMe, careerSummary, education/diplomas/experience/projects/languages/certifications (JSON arrays), skills (JSON string[]), github/portfolio/linkedin, proposalStyle. Injected into every AI prompt. |
| `Feed` | One RSS source | `platform` = unique slug used as the dedup namespace; `promptOverride` appended to AI system prompt for this feed; `enabled` gate. |
| `Job` | A listing | Status enum below. `titleNormalized` for dedup. `keywordScore` (rule-based) vs `aiScore` (0–100). `proposal`/`summary`/`reasoning` = latest successful AI result. `notified` = Telegram already sent. `appliedAt`. |
| `AiRun` | Audit trail | **One row per AI attempt** (success OR failure): promptSystem, promptUser, rawResponse, parsed*, success, errorMessage, latencyMs, model. Cascade-deletes with Job. |
| `ScoringRule` | Keyword weights | `weight` can be negative. Seeded with fixed ids (`seed-laravel`, …) so re-seeding never clobbers edits (`update: {}`). |

```text
enum JobStatus { NEW PROCESSING AI_FAILED READY APPLIED IGNORED ARCHIVED }
```

**Status semantics:** `NEW` stored+scored not yet AI; `PROCESSING` AI in flight; `AI_FAILED` AI errored (has stored error); `READY` AI done awaiting review; `APPLIED`/`IGNORED` owner or auto decisions (`ignoreReason`: `low_score` | `manual`); `ARCHIVED` past retention window, **hidden from default views**.

## 5. The core pipeline (app/api/cron/check/route.ts)

GitHub Actions POSTs every hour with `Authorization: Bearer $CRON_SECRET`. For each enabled feed:

1. `loadFeed(rssUrl)` → fetch (15s timeout, browser UA) → `parseFeedXml` → normalized `RssItem[]` (`{externalId?, title, company?, url, description, publishedAt}`).
2. Per item: `matchExistingJob(feedId, item)` — dedup (see §5.1). Duplicate → bump `lastSeenAt`, skip.
3. New → `scoreJob()` (keyword rules) → if `< keywordThreshold` store `IGNORED/low_score`; else `NEW`.
4. Above-threshold jobs run `processJobWithAi()` sequentially, capped at `maxJobsPerCheck` (remaining stay `NEW` for next run).
5. After each AI run, `maybeNotifyJob()` may fire Telegram.

Errors are isolated per feed (`errors[]` array in the response) — one broken feed never stops the others. Response JSON: `{ok, feedsProcessed, platformsProcessed, jobsCreated, jobsDuplicated, jobsIgnored, jobsAiProcessed, jobsAiFailed, jobsNotified, jobsBackfilled, errors}`. RSS feeds are routed to their own platform pipeline by `Feed.platform` (`baaeed` → `baaeed_jobs`, `wwr` → `wwr_jobs`); the Remotive API pipeline runs independently (one request per run, rate-limited to 4/day via `Settings.remotiveLastFetchedAt`); `platformsProcessed` counts how many platform pipelines ran (`baaeed`/`wwr` when they have enabled feeds, `remotive` when the rate-limit allows, `upwork` when the API is configured) — a value of 0–4.

### 5.1 Dedup (lib/dedupe/matcher.ts) — spec §5

Title normalization: lowercase, trim, collapse whitespace, strip trailing punctuation → `titleNormalized`.

1. If item has `externalId` → match on `(feedId, externalId)`. Hit = duplicate.
2. Else match on `(feedId, titleNormalized, publishedAt)` (exact, UTC). No hit = new job.
3. Same title+time but **different company** (both present) → treated as a genuine repost → new job.

Indexes on `(feedId, externalId)` and `(feedId, titleNormalized, publishedAt)` keep these O(1). Dedup is per-platform only (cross-platform dedup is post-MVP).

### 5.2 Keyword scoring (lib/scoring/engine.ts) — spec §6

Pure function: lowercase title+description, sum weights of enabled rules whose keyword is a substring, floor at 0 (negatives can't push below zero). No external calls. Runs synchronously on every new job.

### 5.3 AI pipeline (lib/ai/pipeline.ts) — spec §7

`loadAiContext()` loads Settings + Profile + **AI Memory** (the 5 most recent `APPLIED` jobs' proposals, `appliedAt desc`) + resolves the API key (Settings wins over `OPENROUTER_API_KEY` env).

`buildSystemPrompt()` fills an editable template (Settings.systemPrompt or a default) with placeholders: `{{profile}}`, `{{recentProposals}}`, `{{feedPromptOverride}}`, `{{summaryInstructions}}`, `{{proposalInstructions}}`. `renderProfile()` serializes the Profile JSON fields; language rule (match posting language: EN/FR/AR) is baked into the default template.

`runPrompt()` tries primary model then fallback once on failure. Each attempt is a separate `callOpenRouter()` → `extractJson()` (tries raw JSON, then fenced blocks, then first `{...}` span) → `aiResponseSchema.parse()` (lenient: numeric-string score, clamps 0–100, requires non-empty summary/reasoning/proposal).

`processJobWithAi()` orchestrates: persist **one `AiRun` per attempt** (never throws), then on success copy parsed fields to the Job and set `READY` (preserving `APPLIED`/`ARCHIVED` on regenerate); on failure set `AI_FAILED`.

**Free-tier reality:** OpenRouter free models rotate/die; a dead `:free` slug → `AI_FAILED` with a 404 error stored. The fix is editing **Settings → AI** (models), not code — the DB row wins over code/seed defaults.

### 5.4 Telegram (lib/telegram/notify.ts) — spec §10

`maybeNotifyJob(jobId)` skips when: no `aiScore`, already `notified`, below `telegramThreshold`, or no credentials. Then **atomically claims** via `updateMany({notified: false → true})` (concurrent check can't double-send). On send failure it releases the claim so the next check retries. Message is MarkdownV2 — `formatter.ts` escapes every literal char (Telegram 400s on the first unescaped `.` `-` `(` `)`, …), while URLs only escape `)` and `\`. The "Open in Looky" link uses `NEXT_PUBLIC_APP_URL` (fallback `APP_URL`, then `localhost:3000`).

### 5.5 Retention/archiving (lib/archive.ts + POST /api/maintenance/archive) — Phase 7

`runRetentionArchive()` archives jobs with `lastSeenAt` older than `historyRetentionDays`. **Deliberate deviation:** `APPLIED` jobs are never archived (they feed AI Memory and dashboard application stats). Manual, session-authenticated only.

## 6. Auth (middleware.ts + lib/auth)

- `POST /api/auth/login` compares bcrypt (`APP_PASSWORD_HASH`) with a fixed 500ms delay on every attempt; success sets an iron-session cookie `looky-session`, 30 days, httpOnly, `Secure` in prod.
- `middleware.ts` protects everything except `/login`, `/api/auth/*`, `/api/cron/*`, static files. Protected API routes without a session get 401; pages redirect to `/login`. `/api/cron/*` and `/api/auth/login` do their own auth (bearer token / password).
- **Environment gotcha (critical):** Next's local env loader expands `$VAR`, which truncates the bcrypt hash → login 401s. Local `.env` must escape every `$` as `\$`. On Vercel env vars are injected verbatim (raw hash, no backslashes/quotes). See the environments table in roadmap_progress.md — keep them byte-for-byte consistent.

## 7. API surface (all under /api; session-protected except auth/cron)

| Route | Methods | Notes |
| ----- | ------- | ----- |
| `/api/auth/login`, `/api/auth/logout` | POST | login: `{password}` |
| `/api/cron/check` | POST | `Bearer $CRON_SECRET`, not session. maxDuration 300. |
| `/api/jobs` | GET | Query: `status, platform, minAiScore, search, page, pageSize`. **Excludes ARCHIVED unless `status=ARCHIVED`** (lib/jobs.ts). |
| `/api/jobs/:id` | GET, PATCH | PATCH: `{status: APPLIED|IGNORED}` (sets appliedAt/ignoreReason) and/or `{proposal}` draft edit. |
| `/api/jobs/:id/regenerate` | POST | Re-runs AI, creates new AiRun, may notify. |
| `/api/feeds`, `/api/feeds/:id`, `/api/feeds/test` | CRUD + POST | `platform` must be lowercase slug; dup platform → 409; delete blocked with jobs → 409. Test parses a URL live without saving. |
| `/api/scoring`, `/api/scoring/:id` | CRUD | weight −1000..1000. |
| `/api/settings` | GET, PATCH | GET returns Settings + Profile. **Secrets never returned** — only `*Configured` booleans. Empty string semantics: API key empty = keep; other optional fields empty = set null. |
| `/api/profile` | PATCH | Partial upsert; empty strings/rows normalized to null. |
| `/api/settings/test-prompt` | POST | Runs current prompts against a sample description, returns parsed JSON, writes nothing. |
| `/api/telegram/test` | POST | Sends a test notification, writes nothing. |
| `/api/stats/overview`, `/api/stats/discovered-30d`, `/api/stats/applications-by-platform` | GET | Dashboard data. |
| `/api/maintenance/archive` | POST | Manual retention trigger (Phase 7). |

Conventions: zod validation on every body/query, first issue message on 400, `P2025` caught for 404s, `dynamic = "force-dynamic"` on all routes.

## 8. UI conventions

- **Pages are async server components** that fetch via Prisma directly and pass serialized props to client components; `export const dynamic = "force-dynamic"` on data pages (dates → ISO strings before crossing to client).
- **Client components** (`"use client"`) do all mutations via `fetch` to the API above and `router.refresh()` to re-fetch server data. Examples: `jobs-table.tsx`, `job-detail-actions.tsx`, all `settings/*-form*.tsx`.
- **Settings tabs** are separate routes under `/settings/:tab` (a tab shell with Link-based triggers). Each tab page reads the Settings row and renders a client form that PATCHes `/api/settings` (or `/api/profile`). "Leave blank to keep" pattern for secrets.
- **Dark mode:** root layout reads `Settings.darkMode` and renders `.dark` on `<html>` (async layout, `force-dynamic`). Client toggles (`dark-mode-toggle.tsx`, General switch) flip the class immediately and PATCH `/api/settings`. `.dark` CSS variables already exist in globals.css — new UI should use Tailwind `dark:` variants.
- shadcn/ui + `cn()` from `lib/utils.ts`. Icons from `lucide-react`.

## 9. Configuration & deployment

- **Settings row beats env vars beats code defaults.** AI models, Telegram credentials, thresholds, retention — if a `Settings` row exists it wins. Check the DB row before "fixing" defaults in code.
- **Env vars** (see .env.example + roadmap_progress.md environments table): `DATABASE_URL` (Neon, used by runtime + `prisma migrate` + seed via prisma.config.ts — `DIRECT_URL` is documented but **not referenced anywhere in code**), `APP_PASSWORD_HASH`, `SESSION_SECRET`, `CRON_SECRET`, `OPENROUTER_API_KEY` (bootstrap; Settings can override), `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID` (bootstrap), `NEXT_PUBLIC_APP_URL` (deep links). `CRON_SECRET` must match across local/Vercel/GitHub Actions exactly.
- **Neon:** the app runs on a single `DATABASE_URL` (Neon pooled string works for runtime, migrate, and seed). The old "pooled vs direct" guidance and `DIRECT_URL` predate the Prisma 7 driver-adapter migration — the code no longer uses `DIRECT_URL`.
- **Deploy:** push to `main` → Vercel auto-deploys. Vercel needs `"postinstall": "prisma generate"` (already set) or the build fails on missing Prisma exports. Fresh env: `npx prisma migrate deploy && npx prisma db seed`.
- **Scheduler:** `.github/workflows/check.yml` (schedule `*/10`, `workflow_dispatch`). Only picked up once on the default branch. Uses `vars.APP_URL` + `secrets.CRON_SECRET`.

## 10. Verification & code quality

- Commands: `npm run lint` (eslint), `npx tsc --noEmit`, `npm run build`. All must pass before considering work done.
- Local testing: `npm install` → `npm run dev` → log in with `looky-admin` → `curl -X POST http://localhost:3000/api/cron/check -H "Authorization: Bearer <CRON_SECRET>"`.
- Don't add comments unless the surrounding code style calls for them; the codebase uses explanatory doc-comments at module/function level, not line noise.
