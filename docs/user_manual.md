# Looky — User Manual

Looky watches RSS feeds from freelance platforms, filters out noise with keyword rules, AI-scores the survivors, writes a draft proposal, and pings you on Telegram when something good appears. You still apply manually — Looky just makes sure you never miss a good listing and never waste time on bad ones.

## How it works (the pipeline)

1. Every 10 minutes a scheduler calls a check endpoint.
2. Each enabled platform feed is fetched and new listings are stored (duplicates are skipped).
3. Every new listing gets a **keyword score** from your scoring rules. Below the threshold → `Ignored`.
4. Above-threshold listings are sent to an AI model, which returns a score (0–100), a summary, a reasoning, and a draft proposal. Results are stored per attempt (audit trail).
5. If the AI score crosses your Telegram threshold, you get one message with an "Open in Looky" link.

Every listing moves through one of these statuses:

| Status | Meaning |
| ------ | ------- |
| New | Stored, keyword-scored, not yet AI-processed |
| Processing | AI call in flight (brief) |
| AI failed | AI errored — has a stored error, retry it |
| Ready | AI done, awaiting your review |
| Applied | You marked it applied |
| Ignored | Auto-ignored (low score) or manually ignored |
| Archived | Old, hidden from default views by retention |

## Login

Single password field. No username or registration. Wrong password shows an error; every attempt is delayed to slow down brute-force attempts. If you lose the password, it's recreated at deploy time (it's an env variable).

## Dashboard

Four cards and two charts:

- **New Jobs** — listings awaiting review (all unreviewed states).
- **High Score** — Ready listings with an AI score at/above your Telegram threshold.
- **Applied** — listings you applied to this week.
- **Avg AI** — average AI score over the last 30 days.
- **Jobs discovered** — new listings per day, last 30 days.
- **Applications per platform** — your applied listings grouped by platform.

## Jobs list

A table of every listing with status badges, keyword/AI scores, and notification/application markers.

- **Filters** — by status, platform, or a title search. Results are paginated.
- **Row actions** (⋮ menu) — Mark Applied, Mark Ignored, Open Original (the external listing).
- **Click a row** to open the job detail page.
- Archived listings are hidden by default — choose the "Archived" filter to see them.

## Job details

The page you'll spend the most time on:

- **Original description** — what the platform posted.
- **AI Summary** and **Why this scored high** — the AI's take.
- **Generated proposal** — a draft, fully editable in the textarea. Proposals are starting points, not final copy.
- **Actions** — Open Original Offer, Mark Applied, Mark Ignored, Regenerate Proposal.
- **AI run history** — a collapsible list of every AI attempt for this job (model, score, success/failure). Nothing is ever thrown away.
- **AI failed** state — shows the stored error with a prominent Retry button.

## Settings

### Profile
Your CV, fed into every AI prompt. Fill in about/career summary, skills (one per line), education, diplomas, experience, projects, languages, certifications, links, and your preferred proposal style. Structured lists use add/remove row editors. Saving here changes future AI prompts.

### Platforms
Your feeds. Add a platform (name + RSS URL), test the URL live before saving, enable/disable, and edit each one. A platform's **prompt override** adds extra instructions to the AI prompt for that feed only.

### AI
Everything about AI scoring: the OpenRouter API key, primary and fallback models, temperature, max tokens, keyword threshold, and the editable system/summary/proposal prompts.

**Test Prompt** is the key tool here: paste a sample job description and it runs your current prompts against it and shows the raw JSON result — nothing is saved. Best feedback loop for tuning prompts.

### Scoring
Your keyword rules: each keyword has a weight (positive boosts, negative penalizes) and can be enabled/disabled. The final score can't go below 0. Changes affect newly ingested listings only — existing ones keep their old scores.

Seeded defaults: Laravel +30, PHP +20, Vue +15, MySQL +10, Node +5, React −5, WordPress −25.

### Telegram
Your bot token, chat ID, and the notification threshold. "Send test notification" verifies the bot works without touching your data. A listing sends exactly one message, the first time its AI score reaches the threshold.

### General
- **Timezone** — how dates render across the app.
- **Max jobs per check** — safety cap on AI calls per run (protects your daily free-model quota).
- **History retention** — after this many days unseen in the feed, a listing becomes Archived. Empty = keep forever. Applied listings are never auto-archived.
- **Dark mode** — applies instantly, saved automatically. Also toggleable from the sidebar.
- **Database maintenance** — manually run the retention job now ("Run maintenance"). It only archives; it never deletes.

## Dark mode

Toggle from the sidebar footer or Settings → General. Persisted server-side, so it follows you across devices.

## AI Memory

The 5 most recent proposals from listings you marked Applied are injected into every new prompt, keeping your generated proposals in a consistent voice. Apply to a few jobs and the tone of new drafts will visibly follow your previous ones.
