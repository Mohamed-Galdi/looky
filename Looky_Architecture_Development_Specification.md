# Looky — Architecture & Development Specification

## 1. Product Overview

Looky is a single-user, self-hosted job-discovery assistant. It watches RSS feeds from freelance platforms, filters out noise with keyword rules, scores the survivors with an AI model, writes a draft proposal, and pings you on Telegram when something good shows up. You still apply manually — Looky's job is to make sure you never miss a good listing and never waste time reading bad ones.

**Design principles:**

1. **Zero recurring cost.** Every service used has a free tier sized for this workload.
2. **The Job Details page is the product.** Everything else exists to get you there faster.
3. **Nothing is thrown away.** Every AI call — prompt, raw response, parsed result — is stored, so you can regenerate, compare, and audit.
4. **Debuggable by design.** Every job's status tells you exactly where it is in the pipeline and why.

---

## 2. Tech Stack & Cost Model

| Layer              | Choice                                        | Free tier ceiling (verified Aug 2026)                                                                                                                                                 |
| ------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework          | Next.js 15 (App Router) + TypeScript          | —                                                                                                                                                                                     |
| Styling            | Tailwind CSS + shadcn/ui                      | —                                                                                                                                                                                     |
| ORM                | Prisma                                        | —                                                                                                                                                                                     |
| Database           | Neon PostgreSQL                               | 100 CU-hours/month, 0.5 GB storage, scale-to-zero after 5 min idle — comfortably enough for a single-user app that's idle most of the day                                             |
| Hosting            | Vercel (Hobby plan)                           | Function duration up to 300s (Fluid compute is on by default); cron jobs are allowed but **capped at once/day** regardless of expression                                              |
| AI                 | OpenRouter, free-tier models (`:free` suffix) | ~20 requests/min, 50 requests/day (rises to 1,000/day permanently after a one-time $10 credit purchase — no obligation to spend more after that); free model roster rotates over time |
| Notifications      | Telegram Bot API                              | Free, no meaningful limits at this volume                                                                                                                                             |
| External scheduler | GitHub Actions (scheduled workflow)           | Free for a personal repo; used only to replace Vercel's daily-cron limitation                                                                                                         |

---

## 3. System Architecture

### 3.1 Pipeline

```text
┌─────────────────┐
│ External         │   Free scheduler (GitHub Actions), fires every 5–10 min
│ scheduler        │   Calls POST /api/cron/check with a bearer secret
└────────┬─────────┘
         │
         ▼
┌─────────────────┐
│ /api/cron/check  │   Vercel serverless function (maxDuration: 300s)
└────────┬─────────┘
         │
         ▼
   For each enabled Feed:
         │
         ▼
   Fetch RSS ──► Parse & validate XML ──► For each item:
                                                │
                                                ▼
                                        Dedup check (§5)
                                        │              │
                                   duplicate         new
                                        │              │
                                update lastSeenAt   Store as Job (status: NEW)
                                        │              │
                                        │              ▼
                                        │      Keyword scoring (§6)
                                        │              │
                                        │      score < threshold?
                                        │        │           │
                                        │       yes          no
                                        │        │           │
                                        │  status: IGNORED   status: PROCESSING
                                        │  (ignoreReason:    │
                                        │   low_score)       ▼
                                        │                OpenRouter call (§7)
                                        │                │           │
                                        │             success      failure
                                        │                │           │
                                        │         status: READY  status: AI_FAILED
                                        │                │
                                        │                ▼
                                        │         AI score ≥ notify threshold?
                                        │                │
                                        │               yes
                                        │                │
                                        │                ▼
                                        │         Telegram notification
                                        │         (notified: true)
                                        ▼
                                  Continue to next item
```

### 3.2 Component responsibilities

- **`lib/rss`** — fetches and parses feed XML, normalizes fields across platforms into a common shape (`{ externalId?, title, company?, url, description, publishedAt }`).
- **`lib/dedupe`** — implements the matching algorithm in §5.
- **`lib/scoring`** — pure function: `(job, rules[]) → number`.
- **`lib/ai`** — builds prompts from Settings + Profile, calls OpenRouter, validates the JSON response, persists an `AiRun` row regardless of outcome.
- **`lib/telegram`** — formats and sends notification messages.
- **`lib/db`** — Prisma client singleton (important on serverless — see §12 for the connection-pooling note).

### 3.3 The cron problem, and its fix

Vercel Hobby cron jobs are limited to once per day no matter how the schedule is written — so a `*/10 * * * *` entry in `vercel.json` will simply fail to deploy. The application code doesn't need to know or care about this: `/api/cron/check` is just a normal protected API route. What triggers it is external.

**Recommended: GitHub Actions scheduled workflow**, since you're already comfortable in a git workflow. It's free, requires no extra account, and lives in the same repo as the app.

```yaml
# .github/workflows/check.yml
name: Check feeds
on:
  schedule:
    - cron: "*/10 * * * *"   # every 10 minutes, UTC
  workflow_dispatch: {}       # allows manual trigger from the Actions tab

jobs:
  trigger:
    runs-on: ubuntu-latest
    steps:
      - name: Call Looky check endpoint
        run: |
          curl -f -X POST https://<your-app>.vercel.app/api/cron/check \
            -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}"
```

Note: GitHub Actions schedules are best-effort and can be delayed by a few minutes during platform load — acceptable for this use case, where "checked every ~10–15 minutes" is the real-world expectation, not a hard guarantee.

**Alternative (no repo needed):** a free account on an external HTTP scheduler (e.g. cron-job.org) pinging the same endpoint on the same schedule. Functionally identical; use this if you'd rather not touch GitHub Actions.

Either way, `/api/cron/check` must reject any request without a correct `Authorization: Bearer ${CRON_SECRET}` header (401), since it's a public URL.

---

## 4. Data Model

### 4.1 Status model (unified)

```
enum JobStatus {
  NEW          // stored, keyword score computed, not yet AI-processed
  PROCESSING   // AI call in flight
  AI_FAILED    // AI call errored or returned unparseable output
  READY        // AI scoring complete, awaiting your review
  APPLIED      // you marked it applied
  IGNORED      // auto-ignored (low keyword score) or manually ignored
  ARCHIVED     // past the history retention window, hidden from default views
}
```

`notified` (boolean) is tracked separately from status — a `READY` job may or may not have crossed the Telegram notification threshold.

### 4.2 Prisma schema

```prisma
// prisma/schema.prisma

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL") // Neon: required for Prisma Migrate, see §12
}

generator client {
  provider = "prisma-client-js"
}

enum JobStatus {
  NEW
  PROCESSING
  AI_FAILED
  READY
  APPLIED
  IGNORED
  ARCHIVED
}

model Feed {
  id              String    @id @default(cuid())
  name            String
  platform        String    @unique // slug, e.g. "baaeed" — dedup namespace
  rssUrl          String
  enabled         Boolean   @default(true)
  checkInterval   Int       @default(600) // seconds; informational, actual cadence set by external scheduler
  promptOverride  String?   @db.Text       // appended to the AI system prompt for this platform only
  lastCheckedAt   DateTime?
  createdAt       DateTime  @default(now())
  jobs            Job[]
}

model Job {
  id               String    @id @default(cuid())
  feedId           String
  feed             Feed      @relation(fields: [feedId], references: [id])
  platform         String    // denormalized copy of feed.platform for fast filtering
  externalId       String?   // from the feed item, if the platform provides one
  title            String
  titleNormalized  String    // lowercased, trimmed, whitespace-collapsed — used for dedup
  company          String?
  url              String
  description      String    @db.Text
  publishedAt      DateTime
  firstSeenAt      DateTime  @default(now())
  lastSeenAt       DateTime  @default(now()) // bumped every check that finds this item still in the feed
  keywordScore     Int       @default(0)
  aiScore          Int?
  summary          String?   @db.Text
  proposal         String?   @db.Text
  reasoning        String?   @db.Text
  status           JobStatus @default(NEW)
  ignoreReason     String?   // "low_score" | "manual"
  notified         Boolean   @default(false)
  appliedAt        DateTime?
  createdAt        DateTime  @default(now())
  aiRuns           AiRun[]

  @@index([feedId, externalId])
  @@index([feedId, titleNormalized, publishedAt])
  @@index([status])
}

// Full audit trail for every AI call — see §7.5
model AiRun {
  id               String   @id @default(cuid())
  jobId            String
  job              Job      @relation(fields: [jobId], references: [id])
  model            String   // e.g. "deepseek/deepseek-r1:free"
  promptSystem     String   @db.Text
  promptUser       String   @db.Text
  rawResponse      String?  @db.Text // raw JSON/text returned by OpenRouter
  parsedSummary    String?  @db.Text
  parsedProposal   String?  @db.Text
  parsedReasoning  String?  @db.Text
  parsedScore      Int?
  success          Boolean
  errorMessage     String?
  latencyMs        Int?
  createdAt        DateTime @default(now())

  @@index([jobId])
}

model ScoringRule {
  id        String   @id @default(cuid())
  keyword   String
  weight    Int      // can be negative, e.g. WordPress -25
  enabled   Boolean  @default(true)
  createdAt DateTime @default(now())
}

// Single row (id = 1). This is your CV, fed into every AI prompt.
model Profile {
  id             Int      @id @default(1)
  aboutMe        String?  @db.Text
  careerSummary  String?  @db.Text
  education      Json?    // [{ degree, institution, year }]
  diplomas       Json?
  experience     Json?    // [{ title, company, period, description }]
  projects       Json?    // [{ name, description, link? }]
  skills         Json?    // string[]
  languages      Json?    // [{ language, level }]
  certifications Json?
  github         String?
  portfolio      String?
  linkedin       String?
  proposalStyle  String?  @db.Text // free-text notes on tone/length preferences
  updatedAt      DateTime @updatedAt
}

// Single row (id = 1). Everything from Settings sections 3–6.
model Settings {
  id                  Int      @id @default(1)

  // AI
  openRouterApiKey    String?
  aiModel             String   @default("deepseek/deepseek-r1:free")
  aiFallbackModel     String?  @default("meta-llama/llama-3.3-70b-instruct:free")
  aiTemperature       Float    @default(0.6)
  aiMaxTokens         Int      @default(1500)
  systemPrompt        String?  @db.Text
  proposalPrompt      String?  @db.Text
  summaryPrompt        String? @db.Text
  keywordThreshold    Int      @default(30) // minimum keyword score to trigger an AI call

  // Telegram
  telegramBotToken    String?
  telegramChatId      String?
  telegramThreshold   Int      @default(70) // minimum AI score to send a notification

  // General
  timezone            String   @default("Africa/Casablanca")
  maxJobsPerCheck     Int      @default(10) // safety cap on AI calls per single check run
  historyRetentionDays Int?    // null = keep forever
  darkMode            Boolean  @default(false)

  updatedAt           DateTime @updatedAt
}
```

**Why one `Settings` row instead of a table per section:** this is a single-user app with no multi-tenancy need. Splitting AI/Telegram/General into separate tables would add joins with no real benefit. The UI still presents them as separate tabs (§9.5) — that's a presentation concern, not a schema concern.

**Why `AiRun` is separate from `Job`:** the `Job` row always reflects the *latest successful* AI result (fast to query for the table/dashboard). `AiRun` keeps every attempt — failed, regenerated, or run against a different model — so "Regenerate Proposal" never destroys history, and you can later compare how different free models scored the same job.

---

## 5. Deduplication Algorithm

Scope: **within a single platform/feed only.** Cross-platform dedup is a post-MVP idea (§16) — the two aren't the same problem (cross-platform requires fuzzy matching against fundamentally different field sets per site).

Per your instruction: title + published time are treated as the reliable baseline (virtually every RSS feed provides both), with external ID and company used as secondary confirmation when the platform happens to expose them.

```text
For each incoming RSS item on Feed F:

1. Normalize the title: lowercase, trim, collapse whitespace,
   strip trailing punctuation. → titleNormalized

2. If the item has an externalId:
      Look up Job where feedId = F.id AND externalId = item.externalId
      → MATCH FOUND → duplicate. Update lastSeenAt. Stop.

3. Else (or if step 2 found nothing):
      Look up Job where feedId = F.id
                     AND titleNormalized = item.titleNormalized
                     AND publishedAt = item.publishedAt (exact, parsed to UTC)

      If no match → NEW JOB. Insert.

      If a match is found:
         If item.company is present AND existing.company is present
                AND item.company != existing.company
            → NOT a duplicate (same title/time, different company —
              treat as a genuine repost/coincidence). Insert as new.
         Else
            → duplicate. Update lastSeenAt. Stop.
```

Implementation notes:

- `publishedAt` is compared exactly (not fuzzy) because it's parsed from the same `pubDate`/`updated` field on every check of the same feed — it won't drift between checks unless the platform itself edits the listing.
- The `(feedId, externalId)` and `(feedId, titleNormalized, publishedAt)` indexes on `Job` (already in the schema above) make both lookups O(1) instead of table scans.
- This logic lives in `lib/dedupe/matcher.ts` as a single exported function `matchExistingJob(feedId, item): Promise<Job | null>`, called once per RSS item inside the cron route.

---

## 6. Scoring Engine

Pure, synchronous, no external calls — runs on every new job immediately after dedup.

```text
function scoreJob(job, rules: ScoringRule[]): number {
  const haystack = (job.title + " " + job.description).toLowerCase()
  let score = 0
  for (rule of rules where rule.enabled):
    if haystack.includes(rule.keyword.toLowerCase()):
      score += rule.weight
  return max(score, 0)  // floor at 0 — negative-weight keywords can't push a job below zero
}
```

The result becomes `Job.keywordScore`. If `keywordScore < Settings.keywordThreshold`, the job is stored with `status: IGNORED, ignoreReason: "low_score"` — **visible in the dashboard for debugging** (per the original requirement) rather than silently dropped, but excluded from default table filters.

---

## 7. AI Pipeline

### 7.1 When it runs

Only for jobs that pass the keyword threshold, and only up to `Settings.maxJobsPerCheck` per single cron run (a safety valve against a sudden burst of matching jobs exhausting the daily OpenRouter quota in one shot). Any jobs beyond that cap stay `NEW` and are picked up on the next check.

### 7.2 Prompt construction

System prompt (editable in Settings → AI, seeded with this default):

```text
You are a freelance job-matching assistant. You will be given the profile
of a freelance developer and a single job listing. Evaluate fit and produce
a proposal in their voice.

## Developer profile
About: {{profile.aboutMe}}
Summary: {{profile.careerSummary}}
Skills: {{profile.skills}}
Experience: {{profile.experience}}
Preferred proposal style: {{profile.proposalStyle}}

## Recent proposals (for consistent voice — see §7.6)
{{recentProposals}}

{{feed.promptOverride}}

Respond with ONLY valid JSON matching this shape, no markdown fences:
{
  "ai_score": <integer 0-100>,
  "summary": "<2-3 sentence plain summary of the job>",
  "reasoning": "<why this score — 2-4 sentences, specific to this job>",
  "proposal": "<the full proposal text, ready to send>"
}
```

User prompt (per job):

```text
Job title: {{job.title}}
Platform: {{job.platform}}
Company: {{job.company}}
Keyword score: {{job.keywordScore}}

Description:
{{job.description}}
```

`summaryPrompt` and `proposalPrompt` fields exist in Settings so you can override the summary/proposal *instructions specifically* without touching the whole system prompt — useful for the "Test Prompt" feature (§9.5) where you want to iterate on one piece at a time.

### 7.3 Response handling

1. Call OpenRouter with `Settings.aiModel`, `aiTemperature`, `aiMaxTokens`.
2. Parse response as JSON; validate against a Zod schema (`ai_score: number 0-100`, `summary/reasoning/proposal: string`).
3. On parse failure or non-2xx response: retry once against `Settings.aiFallbackModel` if set.
4. On second failure: write the `AiRun` row with `success: false` and the error message, set `Job.status = AI_FAILED`. Do not throw — continue processing the next job in the batch.
5. On success: write the `AiRun` row with `success: true` and all parsed fields, then copy `parsedScore/Summary/Proposal/Reasoning` onto the `Job` row itself, set `status: READY`.

### 7.4 Respecting the free-tier budget

OpenRouter's free tier is roughly 20 requests/minute and 50 requests/day (1,000/day after a one-time $10 top-up), and the specific free models available rotate over time. Practical implications baked into the design:

- `maxJobsPerCheck` (default 10) caps AI calls per run — with a 10-minute check interval, worst case is well under the per-minute limit.
- `AI_FAILED` is a first-class, expected status, not an edge case — the dashboard and jobs table surface it directly so a quota exhaustion or a delisted free model is obvious at a glance rather than silently losing jobs.
- The fallback model field means a single delisted/degraded model doesn't stall the whole pipeline.
- If you ever consistently hit the 50/day ceiling, the fix is the one-time $10 OpenRouter credit purchase (raises the cap to 1,000/day permanently) — not a subscription, and not a re-architecture.

### 7.5 Conversation-chain storage (the audit trail)

Every call — success or failure — produces exactly one `AiRun` row:

```
Job → promptSystem/promptUser sent → rawResponse → parsed summary/reasoning/proposal/score
```

This means:

- **Regenerate Proposal** never loses the original context — it just creates a new `AiRun` and updates the `Job`'s pointer fields.
- You can compare prompt versions over time by reading old `AiRun` rows.
- If a free model's output quality drops, you can re-run historical jobs against a different model and diff the results.
- Full audit trail of exactly how every score/proposal was produced, including the raw provider response.

### 7.6 AI Memory (proposal-style consistency)

Before generating a proposal, fetch the 5 most recent `Job` rows where `status = APPLIED`, ordered by `appliedAt desc`, and inject their `proposal` text into the `{{recentProposals}}` prompt placeholder (§7.2). No separate table needed — `Job.status = APPLIED` plus the existing `proposal` field already gives you this for free.

---

## 8. API Specification

All routes under `/api` except `/api/cron/*` and `/api/auth/*` require a valid session cookie (§11); unauthenticated requests get a 401 and the client redirects to `/login`.

| Method | Route                                 | Purpose                                                                               | Notes                                                                                     |
| ------ | ------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| POST   | `/api/auth/login`                     | Verify password, set session cookie                                                   | Body: `{ password }`                                                                      |
| POST   | `/api/auth/logout`                    | Clear session cookie                                                                  |                                                                                           |
| POST   | `/api/cron/check`                     | Run one full check cycle across all enabled feeds                                     | Protected by `CRON_SECRET` bearer token, not session auth. `maxDuration: 300`             |
| GET    | `/api/jobs`                           | List jobs                                                                             | Query: `status`, `platform`, `minAiScore`, `search`, `page`                               |
| GET    | `/api/jobs/:id`                       | Full job detail, including its `AiRun` history                                        |                                                                                           |
| PATCH  | `/api/jobs/:id`                       | Update status (`APPLIED` / `IGNORED`)                                                 | Body: `{ status }`                                                                        |
| POST   | `/api/jobs/:id/regenerate`            | Re-run the AI pipeline for one job                                                    | Creates a new `AiRun`, updates `Job` pointer fields                                       |
| GET    | `/api/feeds`                          | List platforms                                                                        |                                                                                           |
| POST   | `/api/feeds`                          | Add a platform                                                                        | Body matches `Feed` create shape                                                          |
| PATCH  | `/api/feeds/:id`                      | Edit a platform (enable/disable, URL, override prompt)                                |                                                                                           |
| DELETE | `/api/feeds/:id`                      | Remove a platform                                                                     | Jobs remain, `feedId` orphaned reference kept for history — see migration note in Phase 2 |
| GET    | `/api/scoring`                        | List scoring rules                                                                    |                                                                                           |
| POST   | `/api/scoring`                        | Add a rule                                                                            |                                                                                           |
| PATCH  | `/api/scoring/:id`                    | Edit a rule                                                                           |                                                                                           |
| DELETE | `/api/scoring/:id`                    | Remove a rule                                                                         |                                                                                           |
| GET    | `/api/settings`                       | Fetch the single Settings + Profile rows                                              |                                                                                           |
| PATCH  | `/api/settings`                       | Update Settings (partial)                                                             | Split by section on the client, one PATCH per tab save                                    |
| PATCH  | `/api/profile`                        | Update Profile (partial)                                                              |                                                                                           |
| POST   | `/api/settings/test-prompt`           | Run the current system/proposal prompt against a sample job without saving an `AiRun` | Body: `{ sampleDescription }` — returns parsed JSON directly for inspection               |
| POST   | `/api/telegram/test`                  | Send a test notification with current bot token/chat ID                               |                                                                                           |
| GET    | `/api/stats/overview`                 | Dashboard stat cards (New Jobs / High Score / Applied / Avg AI)                       |                                                                                           |
| GET    | `/api/stats/discovered-30d`           | Jobs discovered per day, last 30 days                                                 | Feeds the dashboard chart                                                                 |
| GET    | `/api/stats/applications-by-platform` | Applications grouped by platform                                                      | Feeds the dashboard chart                                                                 |

---

## 9. UI Specification

### 9.1 Login (`/login`)

Single centered card: password field + submit. No username, no registration, no "forgot password" (it's an env var — if lost, redeploy with a new one). On success, redirect to `/dashboard`.

### 9.2 Dashboard (`/dashboard`)

**Stat cards (row of 4):**

```
┌────────────┐  ┌────────────┐  ┌────────────┐  ┌────────────┐
│ New Jobs   │  │ High Score │  │ Applied    │  │ Avg AI     │
│    12      │  │     4      │  │     2      │  │   84%      │
└────────────┘  └────────────┘  └────────────┘  └────────────┘
```

- New Jobs = count where `status = READY` and not yet reviewed (no `appliedAt`, not `IGNORED`)
- High Score = count where `status = READY` and `aiScore ≥ telegramThreshold`
- Applied = count where `status = APPLIED`, this week
- Avg AI = average `aiScore` across `READY`+`APPLIED` jobs, last 30 days

**Charts (below the cards):**

- "Jobs discovered over the last 30 days" — line/bar chart, one point per day, from `/api/stats/discovered-30d`
- "Applications per platform" — bar chart, from `/api/stats/applications-by-platform`

### 9.3 Jobs table (`/jobs`)

Columns: Platform · Title · Published · Checked (= `lastSeenAt`) · Keyword Score · AI Score · Status · Notified · Applied · Actions

- Status renders as a colored badge (7 states from §4.1).
- Filterable by status, platform, and a text search over title.
- Clicking a row opens Job Details (§9.4) — **not** the original RSS link directly, per the redesign.
- Row-level Actions menu: Mark Applied / Mark Ignored / Open Original (quick access without leaving the table).

### 9.4 Job Details (`/jobs/:id`)

```
──────────────────────────────────────────────
Laravel Developer                    Baaeed
Published 2 hours ago    Checked 1 minute ago
Keyword Score 82         AI Score 94
──────────────────────────────────────────────
Original Description
...
──────────────────────────────────────────────
AI Summary
...
──────────────────────────────────────────────
Why this scored high
...
──────────────────────────────────────────────
Generated Proposal
[editable textarea — proposals are drafts, not final copy]
──────────────────────────────────────────────
[Open Original Offer]  [Mark Applied]  [Mark Ignored]  [Regenerate Proposal]
──────────────────────────────────────────────
```

If `status = AI_FAILED`, this page shows the failure state instead of the summary/proposal sections: the error message from the latest `AiRun`, and a prominent "Retry" button (calls `/api/jobs/:id/regenerate`).

If `status = PROCESSING` (should be rare/brief given synchronous processing, but possible mid-check), show a lightweight "scoring in progress" state.

Below the main actions, a collapsible **"AI run history"** section lists every past `AiRun` for this job (model used, date, score, success/fail) — this is where the audit trail (§7.5) becomes visible in the UI.

### 9.5 Settings (`/settings`, tabbed)

**1. Profile** — About me, Career summary, Education, Diplomas, Experience, Projects, Skills, Languages, Certifications, GitHub, Portfolio, LinkedIn, Preferred proposal style. All feed into the AI prompt (§7.2). Structured list fields (education, experience, etc.) use a repeatable-row editor, not raw JSON textareas.

**2. Platforms** — Table of feeds (Enabled toggle, Name, RSS URL, Check interval, Platform prompt override). "Add Platform" button opens a form modal. Each row has a "Test feed" action that fetches and parses the URL live, showing item count and the first parsed item — catches a broken RSS URL before it's saved.

**3. AI** — OpenRouter API Key (masked), Model, Fallback Model, Temperature, Max Tokens, System Prompt, Proposal Prompt, Summary Prompt, Keyword Threshold. **Test Prompt** button: runs the current prompts against a pasted sample job description and shows the raw parsed JSON result inline, without touching the database — this is the fastest feedback loop for prompt iteration.

**4. Scoring** — Editable table: Keyword / Weight / Enabled, with add/remove rows and inline save. Seeded defaults on first run:

| Keyword   | Weight | Enabled |
| --------- | ------ | ------- |
| Laravel   | +30    | ✓       |
| PHP       | +20    | ✓       |
| Vue       | +15    | ✓       |
| MySQL     | +10    | ✓       |
| Node      | +5     | ✓       |
| React     | -5     | ✓       |
| WordPress | -25    | ✓       |

**5. Telegram** — Bot Token, Chat ID, Notification Threshold, "Send test notification" button (calls `/api/telegram/test`).

**6. General** — Timezone, Check frequency (informational — actual cadence is the external scheduler's cron expression, see §3.3 callout box on this tab explaining that), Maximum jobs per check, History retention, Dark mode, Database maintenance (manual trigger for the archival job described in Phase 7).

---

## 10. Telegram Notifications

Sent once per job, the moment `aiScore ≥ Settings.telegramThreshold` is first reached (guarded by `notified: false → true`, so it never double-sends).

```text
🎯 *New high-scoring job* (94%)

*Laravel Developer* — Baaeed

{{summary, truncated to ~200 chars}}

[Open in Looky]({{app_url}}/jobs/{{job.id}})
[Original listing]({{job.url}})
```

Uses Telegram's `parse_mode: MarkdownV2` (with proper character escaping in `lib/telegram/formatter.ts`).

---

## 11. Authentication

No user accounts, no registration — matches your original call, this is a single-user tool.

- `APP_PASSWORD_HASH` env var holds a bcrypt hash (generate once locally with a small script, paste the hash into Vercel's env vars — never store the plaintext password anywhere).
- `POST /api/auth/login` compares the submitted password against the hash with `bcrypt.compare`, and on success sets a signed, httpOnly, `Secure` session cookie (e.g. via `iron-session`) with a long expiry (e.g. 30 days) — this is a personal tool, not a bank.
- `middleware.ts` checks for the session cookie on every route except `/login` and `/api/auth/login`, and separately allows `/api/cron/check` through on the `CRON_SECRET` bearer check instead (it's called by GitHub Actions, not a browser).
- Basic brute-force mitigation: a fixed short delay (e.g. 500ms) on every login attempt, failed or not, plus an in-memory rate limit (e.g. max 10 attempts per 15 minutes per IP) — enough to blunt casual scanning without needing a separate service, given this is internet-reachable on a public Vercel URL.

---

## 12. Folder Structure

```text
looky/
├── .github/
│   └── workflows/
│       └── check.yml
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── app/
│   ├── layout.tsx
│   ├── globals.css
│   ├── login/
│   │   └── page.tsx
│   ├── (dashboard)/
│   │   ├── layout.tsx              # auth-gated shell, sidebar nav
│   │   ├── dashboard/page.tsx
│   │   ├── jobs/
│   │   │   ├── page.tsx
│   │   │   └── [id]/page.tsx
│   │   └── settings/
│   │       ├── page.tsx            # tab shell
│   │       ├── profile/page.tsx
│   │       ├── platforms/page.tsx
│   │       ├── ai/page.tsx
│   │       ├── scoring/page.tsx
│   │       ├── telegram/page.tsx
│   │       └── general/page.tsx
│   └── api/
│       ├── auth/login/route.ts
│       ├── auth/logout/route.ts
│       ├── cron/check/route.ts
│       ├── jobs/route.ts
│       ├── jobs/[id]/route.ts
│       ├── jobs/[id]/regenerate/route.ts
│       ├── feeds/route.ts
│       ├── feeds/[id]/route.ts
│       ├── scoring/route.ts
│       ├── scoring/[id]/route.ts
│       ├── settings/route.ts
│       ├── settings/test-prompt/route.ts
│       ├── profile/route.ts
│       ├── telegram/test/route.ts
│       └── stats/
│           ├── overview/route.ts
│           ├── discovered-30d/route.ts
│           └── applications-by-platform/route.ts
├── components/
│   ├── ui/                          # shadcn primitives
│   ├── dashboard/
│   │   ├── StatCard.tsx
│   │   ├── JobsOverTimeChart.tsx
│   │   └── ApplicationsByPlatformChart.tsx
│   ├── jobs/
│   │   ├── JobsTable.tsx
│   │   ├── StatusBadge.tsx
│   │   └── AiRunHistory.tsx
│   └── settings/
│       ├── ProfileForm.tsx
│       ├── PlatformForm.tsx
│       ├── ScoringTable.tsx
│       ├── AiSettingsForm.tsx
│       ├── TelegramSettingsForm.tsx
│       └── GeneralSettingsForm.tsx
├── lib/
│   ├── auth/
│   │   ├── session.ts
│   │   └── password.ts
│   ├── rss/
│   │   ├── fetcher.ts
│   │   └── parser.ts
│   ├── dedupe/
│   │   └── matcher.ts
│   ├── scoring/
│   │   └── engine.ts
│   ├── ai/
│   │   ├── client.ts               # OpenRouter wrapper
│   │   ├── prompts.ts
│   │   └── schema.ts               # Zod response schema
│   ├── telegram/
│   │   ├── client.ts
│   │   └── formatter.ts
│   └── db/
│       └── prisma.ts               # singleton client, see connection note below
├── middleware.ts
├── vercel.json
├── .env.example
└── package.json
```

**Neon connection note:** on Vercel serverless, use Neon's pooled connection string (`DATABASE_URL`, via PgBouncer) for the app at runtime, and Neon's direct connection string (`DIRECT_URL`) only for running Prisma Migrate — this is why the schema above declares both. Mixing these up is the single most common Prisma+Neon+Vercel deployment bug.

---

## 13. Environment Variables

```bash
# .env.example

# Database (Neon)
DATABASE_URL="postgresql://...pooler.neon.tech/looky?sslmode=require"
DIRECT_URL="postgresql://...neon.tech/looky?sslmode=require"

# Auth
APP_PASSWORD_HASH="$2b$10$..."        # bcrypt hash, generate locally, never commit the plaintext
SESSION_SECRET="..."                   # random 32+ char string, for iron-session

# Cron
CRON_SECRET="..."                      # random string, matches the GitHub Actions secret

# AI
OPENROUTER_API_KEY="..."               # can also be set via Settings UI instead — see note below

# Telegram
TELEGRAM_BOT_TOKEN="..."               # can also be set via Settings UI instead
TELEGRAM_CHAT_ID="..."

# App
NEXT_PUBLIC_APP_URL="https://looky.vercel.app"  # used to build the Telegram deep link
```

Note: `OPENROUTER_API_KEY` and Telegram credentials are modeled as both env-var-settable *and* Settings-UI-editable (the `Settings` table takes precedence if set, falls back to env var). This lets you bootstrap from env vars on first deploy, then manage everything from the UI afterward without a redeploy.

---

## 14. Development Roadmap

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
✓ Dedup matcher (`lib/dedupe`), per §5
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
✓ Full Job Details layout per §9.4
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
✓ AI Memory (last 5 applied proposals injected into future prompts, §7.6)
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

## 15. Deployment Guide

1. **Create the GitHub repository** and push the scaffolded Phase 0 project.

2. **Create a Neon project.** Copy both the pooled (`DATABASE_URL`) and direct (`DIRECT_URL`) connection strings.

3. **Generate `APP_PASSWORD_HASH`** locally:
   
   ```bash
   node -e "console.log(require('bcryptjs').hashSync('your-password-here', 10))"
   ```

4. **Generate `SESSION_SECRET` and `CRON_SECRET`** (any long random strings, e.g. `openssl rand -hex 32`).

5. **Create a Telegram bot** via @BotFather, note the bot token; message the bot once, then use `https://api.telegram.org/bot<token>/getUpdates` to find your chat ID.

6. **Create an OpenRouter account**, generate an API key. Confirm which models currently carry the `:free` suffix at openrouter.ai/models before setting `aiModel`/`aiFallbackModel`, since the free roster rotates.

7. **Import the repo into Vercel.** Set all environment variables from §13 in the Vercel project settings.

8. **Run Prisma migrations** against Neon (`npx prisma migrate deploy`, using `DIRECT_URL`).

9. **Deploy.** Confirm the app is reachable and `/login` works.

10. **Add the GitHub Actions secret** `CRON_SECRET` (Settings → Secrets and variables → Actions) matching the Vercel env var, and confirm `.github/workflows/check.yml` is present on the default branch — GitHub only picks up scheduled workflows once they exist on `main`/`master`.

11. **Trigger the workflow manually** once (`workflow_dispatch` from the Actions tab) to confirm `/api/cron/check` runs end-to-end before waiting for the schedule.

12. **Add your first RSS feed** via Settings → Platforms, use "Test feed" to confirm it parses, then enable it.

13. **Fill in your Profile** in Settings so the AI prompts have real content from day one.

14. **Send a Telegram test notification** to confirm the bot is wired correctly.

15. Let it run — first real check will happen within one scheduler cycle (~10 minutes).
