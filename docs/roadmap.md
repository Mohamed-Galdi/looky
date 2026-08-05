## 1. Development Roadmap

This file covers the build order and deployment process. For the system design, data model, API surface, and UI behavior referenced here, see [architecture_development_specification.md](architecture_development_specification.md).

Each phase is independently deployable and testable. Build in order — later phases assume earlier ones are working, not just written.

### Phase 0 — Project Setup

**Objective**
Get a deployed, empty Next.js app talking to a live Neon database, with auth working.

**Deliverables**
✓ Next.js 15 project scaffolded (App Router, TypeScript, Tailwind, shadcn/ui)
✓ Prisma connected to a Neon database
✓ Login page + session middleware functioning
✓ Deployed to Vercel, reachable at a public URL

**Database**
Initial migration: `Settings`, `Profile` (both seeded with one default row).

**API**
`POST /api/auth/login`, `POST /api/auth/logout`

**UI**
`/login`, empty authenticated `/dashboard` shell (just the sidebar + "Coming soon")

**Acceptance Criteria**

- Visiting any authenticated route while logged out redirects to `/login`.
- Correct password logs in and sets a persistent session; wrong password shows an error and does not set a cookie.
- App is live on a `*.vercel.app` URL.

**Estimated:** 0.5 day

---

### Phase 1 — Feeds, RSS Ingestion & Dedup

**Objective**
Fetch real RSS feeds, parse them, and store deduplicated jobs — no scoring or AI yet.

**Deliverables**
✓ Feed CRUD (add/edit/enable/disable a platform)
✓ RSS fetcher + parser (`lib/rss`)
✓ Dedup matcher (`lib/dedupe`), per Architecture spec §5
✓ `/api/cron/check` route that fetches all enabled feeds and stores new jobs as `NEW`
✓ GitHub Actions workflow calling the endpoint on a schedule

**Database**
`Feed`, `Job` tables (migration)

**API**
`GET/POST /api/feeds`, `PATCH/DELETE /api/feeds/:id`, `POST /api/cron/check`

**UI**
Settings → Platforms tab (with "Test feed" action)

**Acceptance Criteria**

- Adding a real RSS URL and triggering a manual check (`workflow_dispatch` or a direct curl) results in new `Job` rows in the database within the same run.
- Running the check twice in a row without new feed items produces zero new `Job` rows and updates `lastSeenAt` on the existing ones.
- An invalid/unreachable RSS URL on one feed does not stop the other feeds in the same run from being processed (isolate errors per-feed, log and continue).
- A new RSS item appears queryable via `/api/jobs` in under one minute of the scheduler firing.

**Estimated:** 1.5 days

---

### Phase 2 — Dashboard & Jobs Table

**Objective**
Make the ingested data visible and reviewable.

**Deliverables**
✓ Dashboard stat cards + both charts
✓ Jobs table with filtering
✓ Status badges for all 7 states (even though AI-dependent ones aren't reachable yet)

**Database**
None new — this phase is read-only against Phase 1's tables.

**API**
`GET /api/jobs`, `GET /api/stats/overview`, `GET /api/stats/discovered-30d`, `GET /api/stats/applications-by-platform`

**UI**
`/dashboard` (full), `/jobs` (full)

**Acceptance Criteria**

- Stat cards and charts reflect real ingested data and update after a new check run.
- Jobs table filters (status/platform/search) work against real data with correct pagination.

**Estimated:** 1 day

---

### Phase 3 — Keyword Scoring

**Objective**
Score every new job on ingestion and gate AI processing behind a threshold.

**Deliverables**
✓ Scoring engine (`lib/scoring`)
✓ Scoring rules CRUD + seeded default table
✓ `/api/cron/check` updated to score every new job immediately after dedup, and set `IGNORED (low_score)` for anything under threshold

**Database**
`ScoringRule` table (migration), seed data

**API**
`GET/POST /api/scoring`, `PATCH/DELETE /api/scoring/:id`

**UI**
Settings → Scoring tab

**Acceptance Criteria**

- Editing a keyword's weight and re-running a check changes `keywordScore` on newly ingested jobs (does not retroactively rescore existing jobs — that's a manual "Database maintenance" action in Phase 7, not automatic).
- A job scoring below `keywordThreshold` is stored with `status: IGNORED, ignoreReason: "low_score"` and is visible in the jobs table when filtering by that status.

**Estimated:** 1 day

---

### Phase 4 — AI Pipeline

**Objective**
Score qualifying jobs with AI, generate summary/proposal/reasoning, and store the full conversation chain.

**Deliverables**
✓ OpenRouter client wrapper with Zod response validation
✓ Prompt builder pulling from `Profile` + `Settings`
✓ Fallback-model retry logic
✓ `AiRun` persistence on every attempt (success or failure)
✓ `/api/cron/check` updated to run AI scoring for jobs above the keyword threshold, capped at `maxJobsPerCheck`

**Database**
`AiRun` table (migration)

**API**
`POST /api/jobs/:id/regenerate`, `POST /api/settings/test-prompt`

**UI**
Settings → AI tab (with working Test Prompt); Job Details page now shows real AI Summary / Why this scored high / Generated Proposal sections

**Acceptance Criteria**

- A job above the keyword threshold ends up with `status: READY` and populated `aiScore/summary/reasoning/proposal` within one check cycle, under normal API conditions.
- Killing the OpenRouter API key temporarily (simulate failure) results in `status: AI_FAILED` with a stored error message — not a crashed cron run, and not a stuck `PROCESSING` job.
- "Regenerate Proposal" on an existing `READY` job creates a new `AiRun` row and updates the job's displayed proposal, without deleting the previous `AiRun`.
- Test Prompt returns a parsed result in the UI without creating any `Job` or `AiRun` row.

**Estimated:** 2 days (this is the most involved phase — budget extra time for prompt tuning against real free-model output)

---

### Phase 5 — Job Details Page (full)

**Objective**
Build out the page you'll actually spend most of your time on.

**Deliverables**
✓ Full Job Details layout per Architecture spec §9.4
✓ Mark Applied / Mark Ignored actions
✓ AI run history (collapsible list of past `AiRun`s)
✓ AI_FAILED and PROCESSING states handled explicitly

**Database**
None new.

**API**
`PATCH /api/jobs/:id`

**UI**
`/jobs/:id` (full)

**Acceptance Criteria**

- Marking a job Applied updates its status and `appliedAt`, and it disappears from default "needs review" filters while remaining fully visible under an Applied filter.
- AI run history correctly lists every `AiRun` for a job in reverse-chronological order, including failed attempts.

**Estimated:** 1 day

---

### Phase 6 — Telegram Notifications

**Objective**
Get pinged the moment a high-scoring job appears.

**Deliverables**
✓ Telegram client + message formatter
✓ Notification firing wired into `/api/cron/check` (guarded by `notified` flag)
✓ Test notification button

**Database**
None new — uses existing `notified` field on `Job`.

**API**
`POST /api/telegram/test`

**UI**
Settings → Telegram tab

**Acceptance Criteria**

- A job crossing `telegramThreshold` for the first time triggers exactly one Telegram message.
- Re-running the check on the same job does not re-send the notification.
- The "Open in Looky" link in the message correctly deep-links to that job's detail page.

**Estimated:** 0.5 day

---

### Phase 7 — Profile, History, Retention & Polish

**Objective**
Complete the remaining Settings sections and add the housekeeping features.

**Deliverables**
✓ Profile tab (full CV editor)
✓ General tab (timezone, retention, dark mode, manual DB maintenance trigger)
✓ AI Memory (last 5 applied proposals injected into future prompts, Architecture spec §7.6)
✓ History retention job: jobs older than `historyRetentionDays` (if set) transition to `ARCHIVED` and are excluded from default table views
✓ Dark mode toggle wired through

**Database**
None new.

**API**
`PATCH /api/profile`, manual maintenance trigger endpoint (or a script run via Vercel's dashboard/CLI — either is fine for a single-user tool)

**UI**
Settings → Profile, Settings → General, dark mode across the whole app

**Acceptance Criteria**

- Editing the Profile changes the content of subsequent AI prompts (verifiable via Test Prompt or a new `AiRun`'s stored `promptSystem`).
- Setting a retention window and running maintenance moves eligible old jobs to `ARCHIVED` without deleting any data.
- A newly generated proposal's style is visibly influenced by the 5 most recent applied proposals once at least a few exist.

**Estimated:** 1.5 days

---

**Total estimated build time: ~9 days** of focused work, assuming familiarity with the stack builds up through the phases as planned.

---

## 2. Deployment Guide

1. **Create the GitHub repository** and push the scaffolded Phase 0 project.

2. **Create a Neon project.** Copy both the pooled (`DATABASE_URL`) and direct (`DIRECT_URL`) connection strings.

3. **Generate `APP_PASSWORD_HASH`** locally:
   
   ```bash
   node -e "console.log(require('bcryptjs').hashSync('your-password-here', 10))"
   ```

4. **Generate `SESSION_SECRET` and `CRON_SECRET`** (any long random strings, e.g. `openssl rand -hex 32`).

5. **Create a Telegram bot** via @BotFather, note the bot token; message the bot once, then use `https://api.telegram.org/bot<token>/getUpdates` to find your chat ID.

6. **Create an OpenRouter account**, generate an API key. Confirm which models currently carry the `:free` suffix at openrouter.ai/models before setting `aiModel`/`aiFallbackModel`, since the free roster rotates. The proposal prompt should stay language-aware: English, French, and Arabic job posts should receive proposals in the same language.

7. **Import the repo into Vercel.** Set all environment variables from Architecture spec §13 in the Vercel project settings.

8. **Run Prisma migrations** against Neon (`npx prisma migrate deploy`, using `DIRECT_URL`).

9. **Deploy.** Confirm the app is reachable and `/login` works.

10. **Add the GitHub Actions secret** `CRON_SECRET` (Settings → Secrets and variables → Actions) matching the Vercel env var, and confirm `.github/workflows/check.yml` is present on the default branch — GitHub only picks up scheduled workflows once they exist on `main`/`master`.

11. **Trigger the workflow manually** once (`workflow_dispatch` from the Actions tab) to confirm `/api/cron/check` runs end-to-end before waiting for the schedule.

12. **Add your first RSS feed** via Settings → Platforms, use "Test feed" to confirm it parses, then enable it.

13. **Fill in your Profile** in Settings so the AI prompts have real content from day one.

14. **Send a Telegram test notification** to confirm the bot is wired correctly.

15. Let it run — first real check will happen within one scheduler cycle (~10 minutes).