# Platform Integration Blueprint

How to add a new job platform to Looky. This is the checklist-driven guide derived from the current integrations (Baaeed, We Work Remotely, Remotive, Remote OK, Himalayas, and Mostaql) — read [architecture_development_specification.md](architecture_development_specification.md) for the system design, [platform_refactor.md](platform_refactor.md) for why the architecture looks the way it does, and [pipeline_v2_notify_first.md](pipeline_v2_notify_first.md) for the current notify-first flow.

> **Pipeline v2 note:** there is **no AI at ingest** anymore and no per-run OpenRouter budget. One `<platform>Threshold` gates both storing (`NEW` vs `IGNORED`) and the immediate Telegram ping; proposals are generated on demand from the job page against the enabled `ProposalModel` rows. Historical sections below that mention `aiScore`/`summary`/`reasoning` columns, `PROCESSING/READY/AI_FAILED` statuses, or a keyword/Telegram threshold pair predate v2 — follow this file's current wording.

---

## 1. What a "platform" is in Looky

A platform is an **independent ingestion pipeline** feeding one dedicated Prisma table. Each platform owns its own:

- **Fetch layer** — RSS feed, REST API call, or public HTML scrape.
- **Field mapping / normalization** — raw provider fields → the platform's own job table.
- **Dedup strategy** — which keys prove two fetched records are the same listing.
- **Freshness ceiling** — listings older than N hours are dropped before storage.
- **Threshold** — one per-platform notify threshold (Settings → Thresholds).

Everything downstream is **shared and global**: scoring rules (`ScoringRule` has no platform column), the on-demand proposal backend, Telegram credentials, stats, and retention archiving. A new platform plugs into these by extending their dispatch points — it never forks them.

```text
fetch → normalize → freshness gate → dedupe (+ optional filters)
      → keyword score (global rules) → store NEW | IGNORED
      → above threshold → maybeNotifyJob() immediately (no AI)
```

Pipelines run sequentially inside `/api/cron/check` but are **error-isolated**: one platform failing must never stop another.

---

## 2. Before writing code: research the source

Answer these questions first — they determine every later step.

| Question | Why it matters |
| --- | --- |
| Is there an RSS feed or a public API? | Decides the fetcher pattern (§4). Prefer RSS/API over scraping. |
| Does every record have a stable unique ID? | Decides dedup strategy (§6). If not, you need the `(titleNormalized, publishedAt)` fallback. |
| What does the field structure look like? | Decides the Prisma model columns and the AI prompt context block (§8). |
| Are there rate limits or quotas? | Decides whether you need a throttle (like Remotive's 6h gap) or a smaller page size (like Upwork's limit=3 under a 100/day quota). |
| Can the provider return junk (off-site URLs, HTML soup, missing dates)? | Decides validation strictness (Upwork validates every URL is `*.upwork.com`; descriptions are always HTML-stripped). |
| How fast do listings expire? | Sets the freshness ceiling (§7): Mostaql = 24h, the weekly-ish feeds = 7 days. |

Record the answers — they go into the platforms table at the end of this document when the integration ships.

---

## 3. Register the slug

All dispatch points key off a string slug union. For a platform called e.g. `acme`:

**`lib/platforms/types.ts`**

```ts
export type PlatformSlug = "baaeed" | "wwr" | "remotive" | "remoteok" | "himalayas" | "mostaql" | "acme";

export const PLATFORMS: PlatformSlug[] = ["baaeed", "wwr", "remotive", "remoteok", "himalayas", "mostaql", "acme"];

export function isPlatformSlug(value: ...): value is PlatformSlug {
  return value === "baaeed" || value === "wwr" || value === "remotive"
    || value === "remoteok" || value === "himalayas" || value === "mostaql" || value === "acme";
}
```

Also extend `ThresholdsLike` and `thresholdFor()` in the same file (see §9).

Slugs are lowercase, used verbatim in URLs (`/jobs/acme/:id`), as the `platform` column on every platform table, and as the `ProposalMessage.platform`/notify discriminators — pick them carefully, they're permanent.

---

## 4. Build the fetcher

Pick the pattern that matches your source. All fetchers live either in `lib/rss/` (generic RSS) or `lib/<platform>/fetcher.ts` (custom APIs).

### Pattern A — RSS feed (Baaeed, WWR)

No new fetcher needed. `lib/rss/fetcher.ts` + `lib/rss/parser.ts` normalize any RSS/Atom feed into `RssItem { externalId?, title, company?, url, description, publishedAt }`.

If the feed carries **custom elements**, extend the parser's `customFields` list and the WWR-specific branch (`isWwrItem`) — that's exactly how WWR's `region/country/state/skills/category/type/expires_at` got in. Then register the feed in `prisma/seed.ts` so it works out of the box:

```ts
await prisma.feed.upsert({
  where: { platform: "acme" },
  update: { name: "Acme", rssUrl: "https://acme.example/jobs.rss", enabled: true },
  create: { name: "Acme", platform: "acme", rssUrl: "https://acme.example/jobs.rss", enabled: true },
});
```

### Pattern B — Public REST API (Remotive)

Create `lib/<platform>/fetcher.ts`: plain `fetch` with a `User-Agent`, a timeout signal, HTTP error handling, then map raw fields into your normalized shape. Strip HTML from descriptions (copy the `stripHtml` helper — keep the raw HTML too if you want it for display). Export a constant like `REMOTIVE_MIN_INTERVAL_MS` if the API is rate-limited (§7).

### Pattern C — Third-party actor / paid API (historical: Upwork, since dropped)

Same file layout as Pattern B, but additionally:

- Read credentials from env and throw a clear "not configured" error when missing.
- Validate every record aggressively: require id + title, validate the listing URL host (reject anything off-domain), coerce every field defensively (`toNumber`/`toBool`/`toSkills` tolerate strings and nulls).
- Set a generous request timeout (actor runs can take minutes).
- Tolerate wrapper shapes (`[...]`, `{ data: [...] }`, `{ items: [...] }`).
- Sort results newest-first and filter by age before returning.

### Pattern D — Public HTML scraper (Mostaql)

Use a dedicated `lib/<platform>/fetcher.ts` when the source has no supported API,
RSS feed, or third-party provider. Mostaql is the reference implementation:

- Request one fixed, filtered listing URL with a descriptive `User-Agent` and a
  timeout: `https://mostaql.com/projects?category=development%2Csupport&sort=latest`.
- Parse the server-rendered HTML listing rows and sort by the source timestamp.
- Keep only the newest 20 projects from the first page. Do not crawl subsequent
  pages during the cron check.
- Extract the stable numeric project ID from the project URL before doing more
  work.
- Check those IDs against the platform table before requesting detail pages.
- Fetch detail HTML only for unseen projects, with a small delay between requests.
- Prefer structured data such as JSON-LD for full descriptions and metadata, with
  defensive HTML fallbacks because markup can change.
- Reject missing IDs, titles, URLs, or dates; accept a listing only when a usable
  full description is available.
- Keep the description as plain text for scoring/AI and validate every URL is on
  the expected host.

Scrapers must remain read-only: no login, CAPTCHA bypass, form submission, or
authenticated requests. Respect the source's terms and robots guidance, and
keep request volume bounded so a parser failure cannot create an uncontrolled
crawl.

**Normalization rules that apply to all patterns:** trim strings, empty-string → `null`, strip HTML entities from descriptions, parse dates defensively (`Invalid Date` → null/fallback), never trust a URL without checking it parses.

---

## 5. Create the Prisma model + migration

Add `<Platform>Job` to `prisma/schema.prisma`, mapped to `<platform>_jobs`. Start from the **common core** every platform shares, then add provider-specific columns:

```prisma
model AcmeJob {
  id              String    @id @default(cuid())
  // Identity
  externalId      String?   @unique // omit @unique if the source has no stable ID
  title           String
  titleNormalized String
  url             String    @unique
  description     String    @db.Text        // HTML-stripped — scoring + proposal input
  descriptionHtml String?   @db.Text        // optional: original markup
  publishedAt     DateTime                  // use DateTime? + firstSeenAt fallback if the source may omit it
  // Pipeline state (always identical)
  firstSeenAt     DateTime  @default(now())
  lastSeenAt      DateTime  @default(now())
  keywordScore    Int       @default(0)
  proposal        String?   @db.Text
  status          JobStatus @default(NEW)
  ignoreReason    String?   // "low_score" | "manual"
  notified        Boolean   @default(false)
  appliedAt       DateTime?
  viewedAt        DateTime?
  createdAt       DateTime  @default(now())

  @@index([titleNormalized, publishedAt])
  @@index([status])
  @@map("acme_jobs")
}
```

Then extend `Settings` with the per-platform threshold (and a rate-limit timestamp if needed):

```prisma
acmeThreshold Int @default(30)
// acmeLastFetchedAt DateTime?   // only for rate-limited APIs
```

Generate and apply the migration locally:

```bash
npx prisma migrate dev --name add_acme_jobs
```

Rules of thumb:

- `externalId` gets `@unique` **only** when the provider guarantees a stable unique ID. If it can be absent (Baaeed) keep it nullable and rely on dedup fallback (§6).
- Keep `description` as clean plain text — it goes straight into prompts. Keep raw HTML in a separate column if the source provides it.
- Don't invent FKs between platform tables and `ProposalMessage` — its `(platform, jobId)` indexed pair resolves by convention.

---

## 6. Add the dedup function

Add `matchExistingAcmeJob` to `lib/platforms/dedupe.ts`, mirroring the existing four:

1. If the record has an `externalId`: `findUnique({ where: { externalId } })` → on hit, bump `lastSeenAt` and return the row.
2. Else (or no ID): `findFirst({ where: { titleNormalized, publishedAt } })`.
3. Company tiebreaker: same title+time but a *different* known company is treated as a genuine repost → return null (insert as new).
4. On duplicate: bump `lastSeenAt`, return the existing row. On miss: return null.

The `(titleNormalized, publishedAt)` index from §5 keeps both lookups O(1). Dates compare exactly — the same source yields the same parsed date on every check.

Note: Baaeed ↔ WWR also do **cross-platform URL dedup** (each checks the other's table by exact `url` before inserting). Add equivalent checks if your new platform's listings plausibly overlap with an existing one.

---

## 7. Set the freshness ceiling

`lib/platforms/freshness.ts` holds per-platform recency ceilings. Add entries to both maps:

```ts
const DEFAULTS = { ..., acme: 24 * 7 };        // hours
const ENV_KEYS  = { ..., acme: "ACME_MAX_AGE_HOURS" };
```

Guidance: fast-moving marketplaces get tight ceilings (Mostaql = 24h); weekly-ish feeds get 7 days. Anything older than the ceiling is skipped **before** storage — it would waste DB rows and Telegram pings on listings nobody will read. Every ceiling is overridable via its env var without a deploy-time change elsewhere.

For **rate-limited APIs** (the Remotive pattern), enforce spacing in the pipeline itself: store `<platform>LastFetchedAt` in `Settings`, skip the whole pipeline when `now - lastFetched < MIN_INTERVAL_MS`, and update the timestamp **only after a successful fetch** so failures retry next run rather than burning the window.

---

## 8. Write the cron pipeline

Add `runAcmePipeline` to `app/api/cron/check/route.ts`, called between the others:

```ts
await runAcmePipeline({ rules: allRules, settings, budget, counters, errors });
```

Every pipeline follows the same skeleton (copy `runWwrPipeline` for RSS, `runRemotivePipeline` for throttled APIs, `runMostaqlPipeline` for a public HTML scrape):

1. **Config guard** — if credentials are required and missing, push an error onto `errors[]` with `source: "config"` and return (don't crash the run).
2. **Rate-limit gate** — if applicable (§7).
3. **Freshness cutoff** — `freshestAllowedAtFor("acme")`; skip older items (`counters.staleSkipped += 1`).
4. **Per-item loop**: dedupe (§6) → skip duplicates → `scoreJob(...)` against the **global** rules → optional platform filter → create the row with `status: belowThreshold ? "IGNORED" : "NEW"` and matching `ignoreReason` (`"low_score"`, `"filter"`, or null) → **if above threshold, call `maybeNotifyJob(jobId, "acme")` immediately** — there is no AI step and no budget at ingest.
5. **Wrap everything in try/catch** pushing to `errors[{ platform: "acme", source, error }]` — isolation is mandatory.
6. Update `Feed.lastCheckedAt` (RSS platforms), the rate-limit timestamp
   (throttled APIs), or nothing for a normal public HTML scrape such as Mostaql.

For Mostaql specifically, the per-item order is:

```text
fetch first filtered page → extract newest 20 summaries → freshness gate
→ ID dedupe → fetch unseen detail page → normalize full fields
→ keyword score → store → notify if above threshold
```

`maybeNotifyJob` already handles eligibility and exactly-once claiming — don't reimplement it.

---

## 9. Wire the platform dispatch points

These are all the files with a `PlatformSlug` switch that must learn the new slug. Searchable shortcut: grep for `"remotive"` — wherever it appears alongside the other three slugs, your platform needs a branch.

| File | What to add |
| --- | --- |
| `lib/platforms/types.ts` | `ThresholdsLike` field + the `thresholdFor()` branch (done in §3). |
| `lib/platforms/freshness.ts` | Ceiling + env key (done in §7). |
| `lib/jobs.ts` | Extend `AnyJob` union; add branches to `findJob`, `updateJob`, `countJobs`, `listJobs` (with freshness `AND` clause and `publishedAt desc` ordering); `serializeJob` works via `jobUrl`/`jobPublishedAt`/`formatJobMeta` — extend those if your model uses non-standard names. |
| `lib/ai/proposal.ts` | `buildPromptJob`: load the row and map it to `PromptJobLike`. If the source has rich metadata, write a `formatAcmeContext()` helper (mirroring `formatWwrContext`/`formatRemotiveContext`) so proposals see category/salary/skills/etc. Also extend the APPLIED-proposals query in `loadProposalContext`. |
| `lib/platforms/dedupe.ts` | `matchExistingAcmeJob` (done in §6). |
| `lib/telegram/notify.ts` | Three switches: the initial `findUnique`, the atomic `notified` claim (`updateMany ... where notified: false`), and the release-on-failure path. |
| `lib/stats.ts` | Add counts/aggregates for the new table in `getStatsOverview`, `getDiscovered30d`, and `getApplicationsByPlatform`. |
| `lib/archive.ts` | Add the table to the retention `Promise.all`. |
| `app/api/settings/route.ts` | Add `<platform>Threshold` to the Zod schema, `normalizePatch`, and `sanitize`. Never expose secrets — expose `*Configured` booleans only. |
| `app/api/jobs/route.ts` | No change needed — `isPlatformSlug` guards it automatically once §3 is done. Same for `/api/jobs/[platform]/[id]` routes. |

---

## 10. Seed defaults + env vars

- **`prisma/seed.ts`** — register the RSS feed (Pattern A) and/or set threshold defaults in the Settings `create` block. Follow the existing console.log summary style.
- **`.env.example`** — document every new variable with a comment explaining *why* (quota sizes, defaults). Current examples include `UPWORK_MAX_AGE_HOURS`, `MOSTAQL_MAX_AGE_HOURS`, and API keys. On Vercel, mirror them in Project Settings → Environment Variables.
- Secrets stay env-only (keys are never returned by the settings API — only `*Configured` booleans).

---

## 11. UI wiring

Three touch points, all keyed by the slug:

1. **`components/jobs/jobs-platform-tabs.tsx`** — append `{ slug: "acme", label: "Acme" }` to the local `PLATFORMS` array. The tab links to `/jobs?platform=acme` and everything downstream (list, pagination, filters) works through the generic API.
2. **`app/(dashboard)/jobs/[platform]/[id]/page.tsx`** — three edits:
   - the `viewedAt` mark-as-read branch,
   - a platform-specific details grid (only if you have extra metadata worth showing — see Upwork's budget/client grid vs Baaeed having none),
   - `platformLabel()`.
3. **`components/settings/thresholds-form.tsx`** — add the card to `PLATFORM_CARDS` so the notify threshold is configurable without redeploying.

No changes needed to `JobsTable`, status badges, or the dashboard charts — they consume the serialized common shape.

---

## 12. Verification checklist

Run through all of it before calling the integration done:

- [ ] `npx tsc --noEmit` — the exhaustive switches make missing branches a compile error; fix every one.
- [ ] `npm run lint` && `npm run build`.
- [ ] Migration applied: `npx prisma migrate status` (and deployed later with `prisma migrate deploy`).
- [ ] Seed re-run locally: feed registered, thresholds present.
- [ ] Manual cron fire: `POST /api/cron/check` with the bearer secret. Confirm in the response JSON: `platformsProcessed` includes your platform, `jobsCreated > 0`, `errors[]` is empty (or contains your expected config-guard message).
- [ ] Dedup: fire the cron twice — second run should report `jobsDuplicated` for the same listings, not recreate them.
- [ ] Stale gating: confirm nothing older than the ceiling landed in the table.
- [ ] Notify end-to-end: a high-scoring job is stored `NEW`, appears in the right tab, opens at `/jobs/<platform>/:id`, and pings Telegram exactly once when at/above the platform threshold; a below-threshold job lands `IGNORED/low_score`.
- [ ] Failure isolation: break your source temporarily (bad URL/expired key) and verify the other three platforms still process.
- [ ] Update the platforms registry below and, if docs drift, note it in `platform_refactor.md`.

---

## 13. Appendix — Integrated platforms registry

The original registry below documents the first five integrations. The current
Himalayas and Mostaql entries are listed in the addendum immediately after it;
keep both sections current whenever a platform is added or its constraints
change.

| | **Upwork** | **Baaeed** | **We Work Remotely** | **Remotive** | **Remote OK** |
| --- | --- | --- | --- | --- | --- |
| Slug | `upwork` | `baaeed` | `wwr` | `remotive` | `remoteok` |
| Source type | Third-party API via Apify actor (Pattern C) | RSS feed (Pattern A) | RSS feed (Pattern A) | Public REST API (Pattern B) | Public REST API (Pattern B) |
| Endpoint | `POST api.apify.com/v2/actors/vibeworker~upwork-jobs-api/run-sync-get-dataset-items` | `https://baaeed.com/feeds/jobs` | `https://weworkremotely.com/remote-jobs.rss` | `GET https://remotive.com/api/remote-jobs` | `GET https://remoteok.com/api` |
| Fetcher | `lib/platforms/upwork-fetcher.ts` | `lib/rss/*` | `lib/rss/*` (custom fields) | `lib/remotive/fetcher.ts` | `lib/remoteok/fetcher.ts` |
| Constraints | Vibeworker quota ≈100 results/day → `limit=4` per hourly run (96/day); provider sorted newest-first; 120s timeout; API observed returning off-platform URLs → every URL validated against `*.upwork.com` | None specific; items often lack guids | None specific; titles embed the company | Official limit ≈4 req/day, 2/min → pipeline enforces a ≥6h gap via `Settings.remotiveLastFetchedAt` (updated only on success) | No auth, no documented rate limit; terms require a descriptive User-Agent + follow-link attribution. Row 0 of the response is a legal-notice object (no id) — dropped in the fetcher; runs every cron check like Upwork |
| Credentials (env) | `APIFY_API_TOKEN` + `VIBEWORKER_API_KEY` (+ optional `UPWORK_API_ENDPOINT`) | — | — | — | — |
| Stable external ID | Yes (unique) | Sometimes (nullable, non-critical) | Yes (guid == link, unique) | Yes (unique) | Yes (`id`, unique) |
| Dedup strategy | `externalId` only, bumps `lastSeenAt` | `externalId` → fallback `(titleNormalized, publishedAt)` + company-mismatch escape | Same as Baaeed | Same as Baaeed | Same as Baaeed/Remotive |
| Cross-platform URL dedup | No | vs WWR | vs Baaeed | No | No |
| Freshness ceiling | 24h (`UPWORK_MAX_AGE_HOURS`) | 7 days (`BAAEED_MAX_AGE_HOURS`) | 7 days (`WWR_MAX_AGE_HOURS`) | 7 days (`REMOTIVE_MAX_AGE_HOURS`) — API returns months-old rows, gate is essential | 7 days (`REMOTEOK_MAX_AGE_HOURS`) — API returns the full recent history, gate is essential |
| Date semantics | `postedAt` nullable → falls back to `receivedAt`/`firstSeenAt` | `publishedAt` (always set) | `publishedAt` + `expiresAt` | `publication_date` (always set) | `epoch` (unix seconds), ISO `date` fallback — undatable rows dropped in fetcher |
| Platform-specific fields | jobType, budget/budgetMax, experienceLevel, duration, connects, hoursPerWeek, skills[], client{Location,PaymentVerified,TotalSpent,HireRate,Rating,AvgRate}, scores, `upworkUrl` (not `url`), receivedAt | Minimal: title, company (dc:creator), url, description | region, country, state, skills[], category, type, expiresAt, descriptionHtml | companyName, companyLogo, category, jobType, salary, candidateRequiredLocation, descriptionHtml | companyName, applyUrl (only when ≠ url), companyLogo, location, tags[], salaryMin/salaryMax (0 → null), descriptionHtml |
| Quirks handled in code | Titles like "Company: Role" — n/a; HTML-stripped descriptions; fresh-only sort | Company parsed nowhere — straight from feed author | Company parsed from title prefix before the first colon (`parseWwrCompany`) | Description arrives as HTML → stripped copy kept alongside | Legal-notice first row; HTML descriptions stripped; company names arrive HTML-encoded ("H&amp;M") → decoded |
| Filters (beyond keyword score) | Yes — `UpworkFilters` (keywords any/all, jobType, minBudget, skills, minClientRating, paymentVerifiedOnly, excludeCommissionOnly) → `ignoreReason: "filter"` | No | No | No | No |
| AI prompt enrichment | Full context block (budget, client signals, Vibeworker scores) | None (title + description only) | Context block (region/country/type/skills/expires) | Context block (category/type/salary/location) | Context block (company/location/tags/salary range) |
| Feed registered in `Feed` table | No (legacy feed disabled — endpoint returns 401) | Yes, seeded | Yes, seeded | No (API needs no registry) | No (API needs no registry) |
| Table | `upwork_jobs` (`UpworkJob`) | `baaeed_jobs` (`BaaeedJob`) | `wwr_jobs` (`WwrJob`) | `remotive_jobs` (`RemotiveJob`) | `remoteok_jobs` (`RemoteOkJob`) |
| Thresholds (defaults) | 30* | 30 | 30 | 30 | 30 |

Himalayas uses `GET https://himalayas.app/jobs/api?limit=20`, `guid` as its stable ID, a seven-day freshness ceiling (`HIMALAYAS_MAX_AGE_HOURS`), and stores salary, category, location/timezone restrictions, expiry, and application link metadata. Its source attribution is preserved by linking the original Himalayas application URL.

Mostaql uses the public filtered HTML listing `https://mostaql.com/projects?category=development%2Csupport&sort=latest`, keeps only the newest 20 projects from the first page, and fetches detail pages only for unseen projects. The numeric project URL ID is the stable external ID; the default freshness ceiling is 24 hours (`MOSTAQL_MAX_AGE_HOURS`).

### Current platform addendum

| | **Himalayas** | **Mostaql** |
| --- | --- | --- |
| Slug | `himalayas` | `mostaql` |
| Source type | Public REST-style JSON endpoint | Public HTML scraper |
| Endpoint | `GET https://himalayas.app/jobs/api?limit=20` | `https://mostaql.com/projects?category=development%2Csupport&sort=latest` |
| Fetcher | `lib/himalayas/fetcher.ts` | `lib/mostaql/fetcher.ts` |
| Constraints | First page limited to 20; no documented auth requirement | No API/RSS/provider; first filtered page only, newest 20 retained; unseen projects require detail-page requests |
| Stable external ID | `guid` | Numeric ID in `/project/<id>-...` URL |
| Dedup strategy | External ID, then title/date/company fallback | External ID, then title/date/company fallback |
| Freshness ceiling | 7 days (`HIMALAYAS_MAX_AGE_HOURS`) | 24 hours (`MOSTAQL_MAX_AGE_HOURS`) |
| Platform-specific fields | Salary, employment type, categories, location/timezone restrictions, expiry, application link | Owner, budget, delivery days, skills, category, bid count, project status |
| AI prompt enrichment | Company, employment, location, categories, salary, expiry | Owner, budget, delivery days, skills, category, bid count |
| Table | `himalayas_jobs` (`HimalayasJob`) | `mostaql_jobs` (`MostaqlJob`) |
| Thresholds (defaults) | 30 | 30 |

Shared across all platforms: global `ScoringRule` keyword weights, shared Telegram bot, one notify threshold per platform, notification backfill sweep, retention archiving, and the unified `JobStatus` lifecycle (`NEW / APPLIED / IGNORED / ARCHIVED`). The registry's Upwork column and any "keyword/Telegram" threshold pairs predate pipeline v2 (Upwork was later dropped; v2 merged each platform's two thresholds into one — hence 30* above).
