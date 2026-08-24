# Pipeline v2 — Notify-first, manual proposals

> Status: implemented (see phases below). Supersedes the AI-on-ingest flow from
> `architecture_development_specification.md` §7 and the cron description in
> `technical_manual.md` §5.

## Why

The old pipeline burned OpenRouter budget scoring + proposing every
above-threshold job automatically, and the proposal arrived before a human had
decided the job was worth applying to. V2 inverts that: **the machine notifies,
the human decides, and proposals are generated on demand, conversationally.**

## New flow

```
fetch (per-platform source: RSS / API / scrape)
  → dedupe
  → keyword score
  → store (NEW | IGNORED below threshold)
  └─ keywordScore ≥ platform threshold → Telegram ping immediately (no AI)

User visits job page → reviews manually
  → clicks Generate Proposal (picks a free model, adds custom message)
  → refines by replying in the thread
  → applies manually on the platform
```

## Design decisions

| Decision | Choice |
| --- | --- |
| Job statuses | Simplified to `NEW / APPLIED / IGNORED / ARCHIVED`. `PROCESSING`, `AI_FAILED`, `READY` removed. Notification state stays the `notified` flag. |
| Thresholds | One threshold per platform (`<platform>Threshold`, default 30). The old keyword/telegram split existed only because notify was based on a separate AI score — with notify keyed on `keywordScore` there is nothing to separate. |
| Free models | `ProposalModel` DB table seeded with the current defaults; add/remove/toggle from Settings → Proposal Models. No hardcoded list, no live model-directory dependency. |
| Conversation storage | `ProposalMessage` table (`role` user/assistant) per job; replies send the full thread so the model has context. Replaces `AiRun`. |
| Legacy AI data | Dropped: `aiScore`/`summary`/`reasoning` columns and the three dead enum values are gone in the migration. Existing `proposal` text is preserved. |

## Phase 1 — Schema

- `JobStatus` enum: `NEW, APPLIED, IGNORED, ARCHIVED`.
- Migration remaps `PROCESSING/AI_FAILED/READY → NEW` **before** altering the
  Postgres enum type (values cannot be dropped while rows use them).
- All six platform tables drop `aiScore`, `summary`, `reasoning`; keep
  `proposal` (the current accepted draft), `keywordScore`, `notified`.
- Drop `AiRun`; add `ProposalMessage` + `ProposalModel` (see schema.prisma).
- `Settings`: drop `aiModel`, `aiFallbackModel`, `maxJobsPerCheck`,
  `summaryPrompt`; 12 threshold columns collapse to 6 `<platform>Threshold`.
- Seed inserts the default free models.

## Phase 2 — Cron pipeline (`app/api/cron/check/route.ts`)

- `AiBudget` deleted — no AI calls happen at ingest at all.
- After storing a new above-threshold job: `maybeNotifyJob()` directly.
- Backfill sweep keys on `keywordScore ≥ threshold`, statuses `NEW/APPLIED`
  (covers threshold lowering and released notification claims).
- Response counters lose `jobsAiProcessed`/`jobsAiFailed`.
- `lib/platforms/types.ts`: single `thresholdFor()` helper.
- `lib/telegram/notify.ts`: eligibility = `keywordScore ≥ threshold`;
  formatter no longer renders an AI summary.

## Phase 3 — Proposal backend

- `lib/ai/client.ts`: `callOpenRouter()` takes an arbitrary `messages[]` array;
  JSON extraction helpers removed — proposals are plain text.
- `lib/ai/prompts.ts`: proposal-only system template (profile +
  recent APPLIED proposals memory kept).
- `lib/ai/proposal.ts`: loads job context via the existing per-platform
  `format*Context` blocks, builds the thread, persists user+assistant
  `ProposalMessage` rows, updates `job.proposal` on success. A failed turn
  leaves any previous draft untouched.
- Routes:
  - `POST /api/jobs/[platform]/[id]/proposal` — `{message?, model?}`; empty
    thread → initial generation, existing thread → refinement turn.
  - `GET/POST/PATCH/DELETE /api/settings/models` — manage `ProposalModel`.
  - `/api/jobs/[platform]/[id]/regenerate` deleted.
  - Test Prompt repointed at the proposal prompt.

## Phase 4 — UI

- Job detail: `ProposalPanel` (model picker over enabled `ProposalModel`
  rows, custom-message box, thread view, reply input). Editable draft +
  Save + Mark Applied/Ignored unchanged.
- Settings: Proposal Models manager; thresholds page one field per platform.
- Jobs table loses the AI Score column and dead statuses; status badge trimmed.
- Dashboard: unreviewed = `NEW`; "High score" = `keywordScore ≥ threshold`;
  "Avg AI score" card replaced with "Notified".

## Verification checklist

- [ ] Above-threshold new job → Telegram ping, status stays `NEW`, `notified=true`.
- [ ] Below-threshold job → `IGNORED` with `ignoreReason="low_score"`.
- [ ] Lowering a platform threshold backfills pings for older qualifying jobs exactly once.
- [ ] Generate proposal with custom message → assistant reply persisted, `job.proposal` updated.
- [ ] Reply asking for modification → thread-aware answer, draft updated.
- [ ] Dead model slug → error row in thread, previous draft intact.
- [ ] `npx prisma migrate dev` applies cleanly against data containing READY/AI_FAILED rows.
