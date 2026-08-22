import { NextRequest, NextResponse } from "next/server";
import { JobStatus, Prisma } from "@prisma/client";
import type { ScoringRule } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { loadFeed } from "@/lib/rss/fetcher";
import { normalizeTitle } from "@/lib/dedupe/matcher";
import {
  matchExistingBaaeedJob,
  matchExistingUpworkJob,
  matchExistingWwrJob,
  matchExistingRemotiveJob,
  matchExistingRemoteOkJob,
  matchExistingHimalayasJob,
  matchExistingMostaqlJob,
} from "@/lib/platforms/dedupe";
import { filterUpworkJob } from "@/lib/platforms/filters";
import {
  keywordThresholdFor,
  parseUpworkFilters,
  telegramThresholdFor,
  type PlatformSlug,
} from "@/lib/platforms/types";
import { fetchUpworkJobs } from "@/lib/platforms/upwork-fetcher";
import { freshestAllowedAtFor, maxAgeHoursFor } from "@/lib/platforms/freshness";
import { fetchRemotiveJobs, REMOTIVE_MIN_INTERVAL_MS } from "@/lib/remotive/fetcher";
import { fetchRemoteOkJobs } from "@/lib/remoteok/fetcher";
import { fetchHimalayasJobs } from "@/lib/himalayas/fetcher";
import { fetchMostaqlJob, fetchMostaqlSummaries } from "@/lib/mostaql/fetcher";
import { scoreJob } from "@/lib/scoring/engine";
import { processJobWithAi } from "@/lib/ai/pipeline";
import { maybeNotifyJob } from "@/lib/telegram/notify";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

interface RunCounters {
  feedsProcessed: number;
  platformsProcessed: number;
  created: number;
  duplicated: number;
  staleSkipped: number;
  ignored: number;
  aiProcessed: number;
  aiFailed: number;
  notified: number;
}

interface RunError {
  platform: PlatformSlug;
  source: string;
  error: string;
}

// Shared per-run cap on AI calls so a single check never burns the whole
// budget on one platform. Jobs beyond the cap stay NEW and are picked up on the
// next check.
class AiBudget {
  private remaining: number;
  constructor(limit: number) {
    this.remaining = limit;
  }
  tryUse(): boolean {
    if (this.remaining <= 0) return false;
    this.remaining -= 1;
    return true;
  }
}

function emptyCounters(): RunCounters {
  return {
    feedsProcessed: 0,
    platformsProcessed: 0,
    created: 0,
    duplicated: 0,
    staleSkipped: 0,
    ignored: 0,
    aiProcessed: 0,
    aiFailed: 0,
    notified: 0,
  };
}

export async function POST(request: NextRequest) {
  const auth = request.headers.get("authorization");
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [rules, settings] = await Promise.all([
    prisma.scoringRule.findMany({ where: { enabled: true } }),
    prisma.settings.findUnique({ where: { id: 1 } }),
  ]);
  const allRules = rules as ScoringRule[];

  const budget = new AiBudget(settings?.maxJobsPerCheck ?? 10);
  const counters: RunCounters = emptyCounters();
  const backfillCounters = { backfilled: 0 };
  const errors: RunError[] = [];

  // Baaeed, WWR and Upwork run independently: a failure on one platform must
  // never stop the others. Scoring rules are global — the same set applies to
  // every platform.
  await runBaaeedPipeline({
    rules: allRules,
    settings,
    budget,
    counters,
    errors,
  });

  await runWwrPipeline({
    rules: allRules,
    settings,
    budget,
    counters,
    errors,
  });

  await runRemotivePipeline({
    rules: allRules,
    settings,
    budget,
    counters,
    errors,
  });

  await runRemoteOkPipeline({
    rules: allRules,
    settings,
    budget,
    counters,
    errors,
  });

  await runHimalayasPipeline({ rules: allRules, settings, budget, counters, errors });

  await runMostaqlPipeline({ rules: allRules, settings, budget, counters, errors });

  await runUpworkPipeline({
    rules: allRules,
    settings,
    budget,
    counters,
    errors,
  });

  // Backfill notifications: jobs that crossed their platform threshold but
  // never got pinged — e.g. scored before Telegram was configured, or a send
  // that failed and was released (notify.ts keeps `notified: false` on
  // failure). Those jobs are dedup'd as duplicates on later checks, so they'd
  // otherwise never be re-evaluated. `maybeNotifyJob`'s atomic claim keeps
  // this exactly-once.
  await backfillNotifications(settings, backfillCounters);

  return NextResponse.json({
    ok: errors.length === 0,
    feedsProcessed: counters.feedsProcessed,
    platformsProcessed: counters.platformsProcessed,
    jobsCreated: counters.created,
    jobsDuplicated: counters.duplicated,
    jobsStaleSkipped: counters.staleSkipped,
    jobsIgnored: counters.ignored,
    jobsAiProcessed: counters.aiProcessed,
    jobsAiFailed: counters.aiFailed,
    jobsNotified: counters.notified,
    jobsBackfilled: backfillCounters.backfilled,
    errors,
  });
}

async function backfillNotifications(
  settings: Awaited<ReturnType<typeof prisma.settings.findUnique>>,
  counters: { backfilled: number }
) {
  try {
    const thresholds = {
      upwork: telegramThresholdFor(settings, "upwork"),
      baaeed: telegramThresholdFor(settings, "baaeed"),
      wwr: telegramThresholdFor(settings, "wwr"),
      remotive: telegramThresholdFor(settings, "remotive"),
      remoteok: telegramThresholdFor(settings, "remoteok"),
      himalayas: telegramThresholdFor(settings, "himalayas"),
      mostaql: telegramThresholdFor(settings, "mostaql"),
    };
    const statuses: JobStatus[] = ["NEW", "READY", "APPLIED"];

    const [
      upworkBacklog,
      baaeedBacklog,
      wwrBacklog,
      remotiveBacklog,
      remoteokBacklog,
      himalayasBacklog,
      mostaqlBacklog,
    ] = await Promise.all([
      prisma.upworkJob.findMany({
        where: {
          notified: false,
          status: { in: statuses },
          aiScore: { not: null, gte: thresholds.upwork },
        },
        orderBy: { firstSeenAt: "asc" },
        take: 5,
        select: { id: true },
      }),
      prisma.baaeedJob.findMany({
        where: {
          notified: false,
          status: { in: statuses },
          aiScore: { not: null, gte: thresholds.baaeed },
        },
        orderBy: { firstSeenAt: "asc" },
        take: 5,
        select: { id: true },
      }),
      prisma.wwrJob.findMany({
        where: {
          notified: false,
          status: { in: statuses },
          aiScore: { not: null, gte: thresholds.wwr },
        },
        orderBy: { firstSeenAt: "asc" },
        take: 5,
        select: { id: true },
      }),
      prisma.remotiveJob.findMany({
        where: {
          notified: false,
          status: { in: statuses },
          aiScore: { not: null, gte: thresholds.remotive },
        },
        orderBy: { firstSeenAt: "asc" },
        take: 5,
        select: { id: true },
      }),
      prisma.remoteOkJob.findMany({
        where: {
          notified: false,
          status: { in: statuses },
          aiScore: { not: null, gte: thresholds.remoteok },
        },
        orderBy: { firstSeenAt: "asc" },
        take: 5,
        select: { id: true },
      }),
      prisma.himalayasJob.findMany({ where: { notified: false, status: { in: statuses }, aiScore: { not: null, gte: thresholds.himalayas } }, orderBy: { firstSeenAt: "asc" }, take: 5, select: { id: true } }),
      prisma.mostaqlJob.findMany({ where: { notified: false, status: { in: statuses }, aiScore: { not: null, gte: thresholds.mostaql } }, orderBy: { firstSeenAt: "asc" }, take: 5, select: { id: true } }),
    ]);

    for (const { id } of upworkBacklog) {
      const notify = await maybeNotifyJob(id, "upwork");
      if (notify.sent) counters.backfilled += 1;
      else if (notify.error) console.error(`[cron/check] backfill notify job ${id}: ${notify.error}`);
    }
    for (const { id } of baaeedBacklog) {
      const notify = await maybeNotifyJob(id, "baaeed");
      if (notify.sent) counters.backfilled += 1;
      else if (notify.error) console.error(`[cron/check] backfill notify job ${id}: ${notify.error}`);
    }
    for (const { id } of wwrBacklog) {
      const notify = await maybeNotifyJob(id, "wwr");
      if (notify.sent) counters.backfilled += 1;
      else if (notify.error) console.error(`[cron/check] backfill notify job ${id}: ${notify.error}`);
    }
    for (const { id } of remotiveBacklog) {
      const notify = await maybeNotifyJob(id, "remotive");
      if (notify.sent) counters.backfilled += 1;
      else if (notify.error) console.error(`[cron/check] backfill notify job ${id}: ${notify.error}`);
    }
    for (const { id } of remoteokBacklog) {
      const notify = await maybeNotifyJob(id, "remoteok");
      if (notify.sent) counters.backfilled += 1;
      else if (notify.error) console.error(`[cron/check] backfill notify job ${id}: ${notify.error}`);
    }
    for (const { id } of himalayasBacklog) {
      const notify = await maybeNotifyJob(id, "himalayas");
      if (notify.sent) counters.backfilled += 1;
      else if (notify.error) console.error(`[cron/check] backfill notify job ${id}: ${notify.error}`);
    }
    for (const { id } of mostaqlBacklog) {
      const notify = await maybeNotifyJob(id, "mostaql");
      if (notify.sent) counters.backfilled += 1;
      else if (notify.error) console.error(`[cron/check] backfill notify job ${id}: ${notify.error}`);
    }
  } catch (error) {
    console.error("[cron/check] notification backfill failed:", error);
  }
}

// Run AI (when budget allows) then try to notify. The AI failure does not block
// notification — a job may already have a score from a previous run.
async function processNewJob(opts: {
  jobId: string;
  platform: PlatformSlug;
  budget: AiBudget;
  counters: RunCounters;
}) {
  if (!opts.budget.tryUse()) return;

  const result = await processJobWithAi(opts.jobId, opts.platform);
  opts.counters.aiProcessed += 1;
  if (!result.ok) opts.counters.aiFailed += 1;

  const notify = await maybeNotifyJob(opts.jobId, opts.platform);
  if (notify.sent) opts.counters.notified += 1;
  else if (notify.error) console.error(`[cron/check] notify job ${opts.jobId}: ${notify.error}`);
}

async function runBaaeedPipeline(opts: {
  rules: ScoringRule[];
  settings: Awaited<ReturnType<typeof prisma.settings.findUnique>>;
  budget: AiBudget;
  counters: RunCounters;
  errors: RunError[];
}) {
  const feeds = await prisma.feed.findMany({
    where: { enabled: true, platform: "baaeed" },
    orderBy: { createdAt: "asc" },
  });

  const keywordThreshold = keywordThresholdFor(opts.settings, "baaeed");
  const now = new Date();
  // Items published before this cutoff are never stored — they'd be hidden by
  // the listing ceiling anyway and would waste AI budget.
  const minPublishedAt = freshestAllowedAtFor("baaeed");

  // "Processed" means the platform had work this run and the pipeline ran.
  if (feeds.length > 0) opts.counters.platformsProcessed += 1;

  for (const feed of feeds) {
    try {
      const { items } = await loadFeed(feed.rssUrl);

      for (const item of items) {
        if (item.publishedAt.getTime() < minPublishedAt.getTime()) {
          opts.counters.staleSkipped += 1;
          continue;
        }

        const existing = await matchExistingBaaeedJob(item);
        if (existing) {
          opts.counters.duplicated += 1;
          continue;
        }

        // Cross-platform dedup: skip if this URL already exists in another
        // platform's table (e.g. a WWR listing appearing in Baaeed's feed).
        const crossDuplicate = await prisma.wwrJob.findUnique({
          where: { url: item.url },
          select: { id: true },
        });
        if (crossDuplicate) {
          opts.counters.duplicated += 1;
          continue;
        }

        const keywordScore = scoreJob(
          { title: item.title, description: item.description },
          opts.rules
        );
        const belowThreshold = keywordScore < keywordThreshold;

        const job = await prisma.baaeedJob.create({
          data: {
            externalId: item.externalId ?? null,
            title: item.title,
            titleNormalized: normalizeTitle(item.title),
            company: item.company ?? null,
            url: item.url,
            description: item.description,
            publishedAt: item.publishedAt,
            keywordScore,
            status: belowThreshold ? "IGNORED" : "NEW",
            ignoreReason: belowThreshold ? "low_score" : null,
          },
        });
        opts.counters.created += 1;

        if (belowThreshold) {
          opts.counters.ignored += 1;
          continue;
        }

        await processNewJob({ jobId: job.id, platform: "baaeed", budget: opts.budget, counters: opts.counters });
      }

      await prisma.feed.update({
        where: { id: feed.id },
        data: { lastCheckedAt: now },
      });
      opts.counters.feedsProcessed += 1;
    } catch (error) {
      // Isolate errors per feed — a broken feed must not stop the others.
      opts.errors.push({
        platform: "baaeed",
        source: feed.name,
        error: error instanceof Error ? error.message : String(error),
      });
      console.error(`[cron/check] baaeed feed "${feed.name}" failed:`, error);
    }
  }
}

// We Work Remotely titles use "Company: Role" — the first colon separates the
// company from the role. Returns null when there's no usable prefix.
function parseWwrCompany(title: string): string | null {
  const idx = title.indexOf(":");
  if (idx <= 0) return null;
  const company = title.slice(0, idx).trim();
  return company || null;
}

async function runWwrPipeline(opts: {
  rules: ScoringRule[];
  settings: Awaited<ReturnType<typeof prisma.settings.findUnique>>;
  budget: AiBudget;
  counters: RunCounters;
  errors: RunError[];
}) {
  const feeds = await prisma.feed.findMany({
    where: { enabled: true, platform: "wwr" },
    orderBy: { createdAt: "asc" },
  });

  const keywordThreshold = keywordThresholdFor(opts.settings, "wwr");
  const now = new Date();
  // Items published before this cutoff are never stored — they'd be hidden by
  // the listing ceiling anyway and would waste AI budget.
  const minPublishedAt = freshestAllowedAtFor("wwr");

  // "Processed" means the platform had work this run and the pipeline ran.
  if (feeds.length > 0) opts.counters.platformsProcessed += 1;

  for (const feed of feeds) {
    try {
      const { items } = await loadFeed(feed.rssUrl);

      for (const item of items) {
        if (item.publishedAt.getTime() < minPublishedAt.getTime()) {
          opts.counters.staleSkipped += 1;
          continue;
        }

        const existing = await matchExistingWwrJob(item);
        if (existing) {
          opts.counters.duplicated += 1;
          continue;
        }

        // Cross-platform dedup: skip if this URL already exists in another
        // platform's table (e.g. a Baaeed listing appearing in WWR's feed).
        const crossDuplicate = await prisma.baaeedJob.findUnique({
          where: { url: item.url },
          select: { id: true },
        });
        if (crossDuplicate) {
          opts.counters.duplicated += 1;
          continue;
        }

        const keywordScore = scoreJob(
          { title: item.title, description: item.description },
          opts.rules
        );
        const belowThreshold = keywordScore < keywordThreshold;

        const job = await prisma.wwrJob.create({
          data: {
            externalId: item.externalId ?? null,
            title: item.title,
            titleNormalized: normalizeTitle(item.title),
            company: parseWwrCompany(item.title),
            url: item.url,
            description: item.description,
            descriptionHtml: item.descriptionHtml ?? null,
            region: item.region ?? null,
            country: item.country ?? null,
            state: item.state ?? null,
            skills: (item.skills ?? undefined) as Prisma.InputJsonValue | undefined,
            category: item.category ?? null,
            type: item.type ?? null,
            publishedAt: item.publishedAt,
            expiresAt: item.expiresAt ?? null,
            keywordScore,
            status: belowThreshold ? "IGNORED" : "NEW",
            ignoreReason: belowThreshold ? "low_score" : null,
          },
        });
        opts.counters.created += 1;

        if (belowThreshold) {
          opts.counters.ignored += 1;
          continue;
        }

        await processNewJob({ jobId: job.id, platform: "wwr", budget: opts.budget, counters: opts.counters });
      }

      await prisma.feed.update({
        where: { id: feed.id },
        data: { lastCheckedAt: now },
      });
      opts.counters.feedsProcessed += 1;
    } catch (error) {
      // Isolate errors per feed — a broken feed must not stop the others.
      opts.errors.push({
        platform: "wwr",
        source: feed.name,
        error: error instanceof Error ? error.message : String(error),
      });
      console.error(`[cron/check] wwr feed "${feed.name}" failed:`, error);
    }
  }
}

// Remotive API pipeline — single consolidated request, rate-limited to 4/day.
// The pipeline checks Settings.remotiveLastFetchedAt and skips if the last fetch
// was less than 6 hours ago.
async function runRemotivePipeline(opts: {
  rules: ScoringRule[];
  settings: Awaited<ReturnType<typeof prisma.settings.findUnique>>;
  budget: AiBudget;
  counters: RunCounters;
  errors: RunError[];
}) {
  const now = new Date();
  const lastFetched = opts.settings?.remotiveLastFetchedAt;
  if (lastFetched && now.getTime() - lastFetched.getTime() < REMOTIVE_MIN_INTERVAL_MS) {
    return; // rate-limited — skip this run
  }

  opts.counters.platformsProcessed += 1;

  try {
    const items = await fetchRemotiveJobs();
    const keywordThreshold = keywordThresholdFor(opts.settings, "remotive");
    // The API returns ~100 recent jobs including months-old ones; anything past
    // the ceiling is skipped so it never reaches the DB or AI budget.
    const minPublishedAt = freshestAllowedAtFor("remotive");

    for (const item of items) {
      if (item.publishedAt.getTime() < minPublishedAt.getTime()) {
        opts.counters.staleSkipped += 1;
        continue;
      }

      const existing = await matchExistingRemotiveJob(item);
      if (existing) {
        opts.counters.duplicated += 1;
        continue;
      }

      const keywordScore = scoreJob(
        { title: item.title, description: item.description },
        opts.rules
      );
      const belowThreshold = keywordScore < keywordThreshold;

      const job = await prisma.remotiveJob.create({
        data: {
          externalId: item.externalId,
          title: item.title,
          titleNormalized: normalizeTitle(item.title),
          companyName: item.companyName,
          url: item.url,
          companyLogo: item.companyLogo,
          category: item.category,
          jobType: item.jobType,
          salary: item.salary,
          candidateRequiredLocation: item.candidateRequiredLocation,
          description: item.description,
          descriptionHtml: item.descriptionHtml,
          publishedAt: item.publishedAt,
          keywordScore,
          status: belowThreshold ? "IGNORED" : "NEW",
          ignoreReason: belowThreshold ? "low_score" : null,
        },
      });
      opts.counters.created += 1;

      if (belowThreshold) {
        opts.counters.ignored += 1;
        continue;
      }

      await processNewJob({ jobId: job.id, platform: "remotive", budget: opts.budget, counters: opts.counters });
    }

    // Update the rate-limit timestamp on success.
    await prisma.settings.upsert({
      where: { id: 1 },
      update: { remotiveLastFetchedAt: now },
      create: { id: 1, remotiveLastFetchedAt: now },
    });
  } catch (error) {
    opts.errors.push({
      platform: "remotive",
      source: "remotive-api",
      error: error instanceof Error ? error.message : String(error),
    });
    console.error("[cron/check] remotive pipeline failed:", error);
  }
}

// Remote OK API pipeline — single consolidated request to the public endpoint.
// No auth and no documented rate limit, so it runs on every check like Upwork;
// the freshness ceiling drops the API's months-old tail before storage. The
// legal-notice first row and undatable rows are already filtered by the fetcher.
async function runRemoteOkPipeline(opts: {
  rules: ScoringRule[];
  settings: Awaited<ReturnType<typeof prisma.settings.findUnique>>;
  budget: AiBudget;
  counters: RunCounters;
  errors: RunError[];
}) {
  opts.counters.platformsProcessed += 1;

  try {
    const items = await fetchRemoteOkJobs();
    const keywordThreshold = keywordThresholdFor(opts.settings, "remoteok");
    // The API returns the full recent history; anything past the ceiling is
    // skipped so it never reaches the DB or AI budget.
    const minPublishedAt = freshestAllowedAtFor("remoteok");

    for (const item of items) {
      if (item.publishedAt.getTime() < minPublishedAt.getTime()) {
        opts.counters.staleSkipped += 1;
        continue;
      }

      const existing = await matchExistingRemoteOkJob(item);
      if (existing) {
        opts.counters.duplicated += 1;
        continue;
      }

      const keywordScore = scoreJob(
        { title: item.title, description: item.description },
        opts.rules
      );
      const belowThreshold = keywordScore < keywordThreshold;

      const job = await prisma.remoteOkJob.create({
        data: {
          externalId: item.externalId,
          title: item.title,
          titleNormalized: normalizeTitle(item.title),
          companyName: item.companyName,
          url: item.url,
          applyUrl: item.applyUrl,
          companyLogo: item.companyLogo,
          location: item.location,
          tags: (item.tags.length > 0 ? item.tags : undefined) as Prisma.InputJsonValue | undefined,
          salaryMin: item.salaryMin,
          salaryMax: item.salaryMax,
          description: item.description,
          descriptionHtml: item.descriptionHtml,
          publishedAt: item.publishedAt,
          keywordScore,
          status: belowThreshold ? "IGNORED" : "NEW",
          ignoreReason: belowThreshold ? "low_score" : null,
        },
      });
      opts.counters.created += 1;

      if (belowThreshold) {
        opts.counters.ignored += 1;
        continue;
      }

      await processNewJob({ jobId: job.id, platform: "remoteok", budget: opts.budget, counters: opts.counters });
    }
  } catch (error) {
    opts.errors.push({
      platform: "remoteok",
      source: "remoteok-api",
      error: error instanceof Error ? error.message : String(error),
    });
    console.error("[cron/check] remoteok pipeline failed:", error);
  }
}

// Himalayas API pipeline. The first page is enough for hourly monitoring; the
// provider's freshness gate prevents older feed records from entering Looky.
async function runHimalayasPipeline(opts: {
  rules: ScoringRule[];
  settings: Awaited<ReturnType<typeof prisma.settings.findUnique>>;
  budget: AiBudget;
  counters: RunCounters;
  errors: RunError[];
}) {
  opts.counters.platformsProcessed += 1;
  try {
    const items = await fetchHimalayasJobs();
    const keywordThreshold = keywordThresholdFor(opts.settings, "himalayas");
    const minPublishedAt = freshestAllowedAtFor("himalayas");
    for (const item of items) {
      if (item.publishedAt.getTime() < minPublishedAt.getTime()) {
        opts.counters.staleSkipped += 1;
        continue;
      }
      const existing = await matchExistingHimalayasJob(item);
      if (existing) {
        opts.counters.duplicated += 1;
        continue;
      }
      const keywordScore = scoreJob({ title: item.title, description: item.description }, opts.rules);
      const belowThreshold = keywordScore < keywordThreshold;
      const job = await prisma.himalayasJob.create({ data: {
        externalId: item.externalId, title: item.title, titleNormalized: normalizeTitle(item.title),
        companyName: item.companyName, companySlug: item.companySlug, companyLogo: item.companyLogo,
        url: item.url, applicationLink: item.applicationLink, employmentType: item.employmentType,
        locationRestrictions: item.locationRestrictions as Prisma.InputJsonValue,
        timezoneRestriction: item.timezoneRestriction as Prisma.InputJsonValue,
        category: item.category as Prisma.InputJsonValue, parentCategories: item.parentCategories as Prisma.InputJsonValue,
        minSalary: item.minSalary, maxSalary: item.maxSalary, salaryPeriod: item.salaryPeriod, currency: item.currency,
        excerpt: item.excerpt, description: item.description, descriptionHtml: item.descriptionHtml,
        publishedAt: item.publishedAt, expiresAt: item.expiresAt, keywordScore,
        status: belowThreshold ? "IGNORED" : "NEW", ignoreReason: belowThreshold ? "low_score" : null,
      } });
      opts.counters.created += 1;
      if (belowThreshold) { opts.counters.ignored += 1; continue; }
      await processNewJob({ jobId: job.id, platform: "himalayas", budget: opts.budget, counters: opts.counters });
    }
  } catch (error) {
    opts.errors.push({ platform: "himalayas", source: "himalayas-api", error: error instanceof Error ? error.message : String(error) });
    console.error("[cron/check] himalayas pipeline failed:", error);
  }
}

// Mostaql pipeline — scrape the filtered first page, retain only the newest 20
// projects, and fetch full detail pages only for unseen project IDs.
async function runMostaqlPipeline(opts: {
  rules: ScoringRule[];
  settings: Awaited<ReturnType<typeof prisma.settings.findUnique>>;
  budget: AiBudget;
  counters: RunCounters;
  errors: RunError[];
}) {
  opts.counters.platformsProcessed += 1;
  try {
    const summaries = await fetchMostaqlSummaries();
    const keywordThreshold = keywordThresholdFor(opts.settings, "mostaql");
    const minPublishedAt = freshestAllowedAtFor("mostaql");

    for (const summary of summaries) {
      if (summary.publishedAt.getTime() < minPublishedAt.getTime()) {
        opts.counters.staleSkipped += 1;
        continue;
      }

      const existing = await matchExistingMostaqlJob(summary);
      if (existing) {
        opts.counters.duplicated += 1;
        continue;
      }

      const item = await fetchMostaqlJob(summary);
      const keywordScore = scoreJob({ title: item.title, description: item.description }, opts.rules);
      const belowThreshold = keywordScore < keywordThreshold;
      const job = await prisma.mostaqlJob.create({ data: {
        externalId: item.externalId,
        title: item.title,
        titleNormalized: normalizeTitle(item.title),
        company: item.company,
        url: item.url,
        description: item.description,
        descriptionHtml: item.descriptionHtml,
        budgetMin: item.budgetMin,
        budgetMax: item.budgetMax,
        deliveryDays: item.deliveryDays,
        skills: item.skills as Prisma.InputJsonValue,
        category: item.category,
        bidCount: item.bidCount,
        sourceStatus: item.status,
        publishedAt: item.publishedAt,
        keywordScore,
        status: belowThreshold ? "IGNORED" : "NEW",
        ignoreReason: belowThreshold ? "low_score" : null,
      } });
      opts.counters.created += 1;

      if (belowThreshold) {
        opts.counters.ignored += 1;
        continue;
      }
      await processNewJob({ jobId: job.id, platform: "mostaql", budget: opts.budget, counters: opts.counters });
    }
  } catch (error) {
    opts.errors.push({ platform: "mostaql", source: "mostaql-scraper", error: error instanceof Error ? error.message : String(error) });
    console.error("[cron/check] mostaql pipeline failed:", error);
  }
}

async function runUpworkPipeline(opts: {
  rules: ScoringRule[];
  settings: Awaited<ReturnType<typeof prisma.settings.findUnique>>;
  budget: AiBudget;
  counters: RunCounters;
  errors: RunError[];
}) {
  const apiKey = process.env.VIBEWORKER_API_KEY?.trim();
  const token = process.env.APIFY_API_TOKEN?.trim();
  const endpoint = process.env.UPWORK_API_ENDPOINT?.trim();

  if (!apiKey || !token) {
    opts.errors.push({
      platform: "upwork",
      source: "config",
      error: "APIFY_API_TOKEN / VIBEWORKER_API_KEY not set",
    });
    return;
  }

  opts.counters.platformsProcessed += 1;

  try {
    const filters = parseUpworkFilters(opts.settings?.upworkFilters);
    const keywordThreshold = keywordThresholdFor(opts.settings, "upwork");

    const jobs = await fetchUpworkJobs({
      apiKey,
      token,
      endpoint,
      keywords: filters.keywords,
      maxAgeHours: maxAgeHoursFor("upwork"),
    });

    for (const item of jobs) {
      const existing = await matchExistingUpworkJob(item.externalId);
      if (existing) {
        await prisma.upworkJob.update({
          where: { id: existing.id },
          data: { lastSeenAt: new Date() },
        });
        opts.counters.duplicated += 1;
        continue;
      }

      const keywordScore = scoreJob(
        { title: item.title, description: item.description },
        opts.rules
      );
      const filtered = filterUpworkJob(
        {
          title: item.title,
          description: item.description,
          jobType: item.jobType,
          budget: item.budget,
          budgetMax: item.budgetMax,
          skills: item.skills,
          clientRating: item.clientRating,
          clientPaymentVerified: item.clientPaymentVerified,
        },
        filters
      );
      const belowThreshold = !filtered.eligible || keywordScore < keywordThreshold;

      const job = await prisma.upworkJob.create({
        data: {
          externalId: item.externalId,
          title: item.title,
          titleNormalized: normalizeTitle(item.title),
          category: item.category,
          jobType: item.jobType,
          budget: item.budget,
          budgetMax: item.budgetMax,
          experienceLevel: item.experienceLevel,
          duration: item.duration,
          connects: item.connects,
          hoursPerWeek: item.hoursPerWeek,
          skills: item.skills ?? undefined,
          clientLocation: item.clientLocation,
          clientPaymentVerified: item.clientPaymentVerified,
          clientTotalSpent: item.clientTotalSpent,
          clientHireRate: item.clientHireRate,
          clientRating: item.clientRating,
          clientAvgRate: item.clientAvgRate,
          description: item.description,
          upworkUrl: item.upworkUrl,
          scores: (item.scores ?? undefined) as Prisma.InputJsonValue | undefined,
          postedAt: item.postedAt,
          receivedAt: item.receivedAt,
          keywordScore,
          status: belowThreshold ? "IGNORED" : "NEW",
          ignoreReason: belowThreshold ? (filtered.eligible ? "low_score" : "filter") : null,
        },
      });
      opts.counters.created += 1;

      if (belowThreshold) {
        opts.counters.ignored += 1;
        continue;
      }

      await processNewJob({ jobId: job.id, platform: "upwork", budget: opts.budget, counters: opts.counters });
    }
  } catch (error) {
    opts.errors.push({
      platform: "upwork",
      source: "upwork-api",
      error: error instanceof Error ? error.message : String(error),
    });
    console.error("[cron/check] upwork pipeline failed:", error);
  }
}
