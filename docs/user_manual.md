# Looky — User Manual

Looky watches six remote-work platforms (RSS feeds, public APIs, one scraper), filters out noise with keyword rules, and pings you on Telegram the moment something good appears. Nothing is AI-scored automatically — when a listing looks worth pursuing, you open it and generate a proposal on demand with a free AI model. You still apply manually; Looky just makes sure you never miss a good listing and never waste time on bad ones.

## How it works (the pipeline)

1. Every hour a scheduler calls a check endpoint.
2. Each platform's source is fetched and new listings are stored (duplicates are skipped).
3. Every new listing gets a **keyword score** from your scoring rules.
4. Below that platform's threshold → `Ignored`, no fuss.
5. At/above it → stored as `New` and you get **one Telegram message** with an "Open in Looky" link. No AI tokens spent at this stage.

Every listing moves through one of these statuses:

| Status | Meaning |
| ------ | ------- |
| New | Passed its platform threshold, waiting for your review |
| Applied | You marked it applied |
| Ignored | Auto-ignored (low score) or manually ignored |
| Archived | Old, hidden from default views by retention |

## Login

Single password field. No username or registration. Wrong password shows an error; every attempt is delayed to slow down brute-force attempts. If you lose the password, it's recreated at deploy time (it's an env variable).

## Dashboard

Four cards and two charts:

- **New Jobs** — listings awaiting review.
- **Notified** — listings that pinged Telegram (score reached their platform threshold).
- **Applied** — listings you applied to this week.
- **Thresholds** — each platform's current notify threshold, shown per platform.
- **Jobs discovered** — new listings per day, last 30 days.
- **Applications per platform** — your applied listings grouped by platform.

## Jobs list

A table of every listing with status badges, keyword scores, and notification/application markers.

- **Filters** — by status, platform, or a title search. Results are paginated.
- **Row actions** (⋮ menu) — Mark Applied, Mark Ignored, Open Original (the external listing).
- **Click a row** to open the job detail page.
- Archived listings are hidden by default — choose the "Archived" filter to see them.

## Job details

The page you'll spend the most time on:

- **Original description** — what the platform posted.
- **Keyword score badge** — how strongly it matched your rules.
- **Proposal panel** — pick one of the free models, optionally add custom instructions ("mention my Laravel API work"), and hit Generate. Don't like it? Reply in the thread asking for changes ("shorter", "more formal", "in French") — the conversation gives the model context. The latest answer lands in the editable draft box below.
- **Draft textarea** — fully editable; Save keeps your edits. Proposals are starting points, not final copy.
- **Actions** — Open Original Offer, Mark Applied, Mark Ignored.
- **Conversation history** — every generate/reply attempt is kept (model, success/failure). A failed generation never destroys your existing draft. Nothing is ever thrown away.

## Settings

### Profile
Your CV, fed into every proposal prompt. Fill in about/career summary, skills (one per line), education, experience, projects, languages, links, and your preferred proposal style. Structured lists use add/remove row editors. Saving here changes future generations.

### Platforms
Your RSS feeds (Baaeed, We Work Remotely). Add a feed (name + RSS URL), test the URL live before saving, enable/disable, and edit each one. Other platforms are built in and need no setup.

### Thresholds
One notify threshold per platform: a new listing whose keyword score reaches it pings Telegram; lower scores go straight to Ignored. Lowering a threshold backfills pings for older qualifying listings on the next check.

### AI
Everything about proposal generation: the OpenRouter API key, temperature, max tokens, the editable system prompt, proposal instructions, and the **Proposal Models** list — add/remove/toggle the free models offered in each job's model picker. Disabled ones stay configured but hidden from the picker.

**Test Prompt** is the key tool here: paste a sample job description and it runs your current prompts against it, showing the raw model output with which model answered and how long it took — nothing is saved. Best feedback loop for tuning prompts.

### Scoring
Your keyword rules: each keyword has a weight (positive boosts, negative penalizes) and can be enabled/disabled. The final score can't go below 0. Changes affect newly ingested listings only — existing ones keep their old scores.

### Telegram
Your bot token and chat ID. "Send test notification" verifies the bot works without touching your data. A listing sends exactly one message, the first time its keyword score reaches its platform threshold.

### General
- **Timezone** — how dates render across the app.
- **History retention** — after this many days unseen in its source, a listing becomes Archived. Empty = keep forever. Applied listings are never auto-archived.
- **Dark mode** — applies instantly, saved automatically. Also toggleable from the sidebar.
- **Database maintenance** — manually run the retention job now ("Run maintenance"). It only archives; it never deletes.

## Dark mode

Toggle from the sidebar footer or Settings → General. Persisted server-side, so it follows you across devices.

## AI Memory

The 5 most recent proposals from listings you marked Applied are injected into every new prompt, keeping your generated proposals in a consistent voice. Apply to a few jobs and the tone of new drafts will visibly follow your previous ones.
