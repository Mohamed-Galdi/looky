import { NextRequest, NextResponse } from "next/server";
import type { Feed, Job, ScoringRule } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { loadFeed } from "@/lib/rss/fetcher";
import { matchExistingJob, normalizeTitle } from "@/lib/dedupe/matcher";
import { scoreJob } from "@/lib/scoring/engine";
import { processJobWithAi } from "@/lib/ai/pipeline";
import { maybeNotifyJob } from "@/lib/telegram/notify";
import type { RssItem } from "@/lib/rss/parser";

const DEFAULT_KEYWORD_THRESHOLD = 30;
const DEFAULT_MAX_JOBS_PER_CHECK = 10;

export const maxDuration = 300;
export const dynamic = "force-dynamic";

interface RunError {
  feedId: string;
  feedName: string;
  error: string;
}

export async function POST(request: NextRequest) {
  const auth = request.headers.get("authorization");
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const feeds = await prisma.feed.findMany({
    where: { enabled: true },
    orderBy: { createdAt: "asc" },
  });

  const [rules, settings] = await Promise.all([
    prisma.scoringRule.findMany({ where: { enabled: true } }),
    prisma.settings.findUnique({ where: { id: 1 } }),
  ]);
  const scoringRules = rules as ScoringRule[];
  const keywordThreshold = settings?.keywordThreshold ?? DEFAULT_KEYWORD_THRESHOLD;
  const maxJobsPerCheck = settings?.maxJobsPerCheck ?? DEFAULT_MAX_JOBS_PER_CHECK;

  const now = new Date();
  const errors: RunError[] = [];
  let feedsProcessed = 0;
  let jobsCreated = 0;
  let jobsDuplicated = 0;
  let jobsIgnored = 0;
  let jobsAiProcessed = 0;
  let jobsAiFailed = 0;
  let jobsNotified = 0;
  let jobsBackfilled = 0;
  let aiBudget = maxJobsPerCheck;

  for (const feed of feeds) {
    try {
      const { items } = await loadFeed(feed.rssUrl);
      let created = 0;
      let duplicated = 0;

      for (const item of items) {
        const existing = await matchExistingJob(feed.id, item);
        if (existing) {
          duplicated += 1;
          continue;
        }

        const job = await createJob(feed, item, scoringRules, keywordThreshold);
        created += 1;

        if (job.status === "IGNORED") {
          jobsIgnored += 1;
          continue;
        }

        // Above the keyword threshold → AI pipeline, capped per run. Jobs beyond
        // the cap stay NEW and are picked up on the next check.
        if (aiBudget > 0) {
          aiBudget -= 1;
          const result = await processJobWithAi(job.id);
          jobsAiProcessed += 1;
          if (!result.ok) jobsAiFailed += 1;
          // First time a job's AI score crosses telegramThreshold → ping.
          const notify = await maybeNotifyJob(job.id);
          if (notify.sent) jobsNotified += 1;
          else if (notify.error) console.error(`[cron/check] notify job ${job.id}: ${notify.error}`);
        }
      }

      await prisma.feed.update({
        where: { id: feed.id },
        data: { lastCheckedAt: now },
      });

      feedsProcessed += 1;
      jobsCreated += created;
      jobsDuplicated += duplicated;
    } catch (error) {
      // Isolate errors per feed — a broken feed must not stop the others.
      errors.push({
        feedId: feed.id,
        feedName: feed.name,
        error: error instanceof Error ? error.message : String(error),
      });
      console.error(`[cron/check] feed "${feed.name}" failed:`, error);
    }
  }

  // Backfill notifications: jobs that crossed telegramThreshold but never got
  // pinged — e.g. scored before Telegram was configured, or a send that failed
  // and was released (notify.ts keeps `notified: false` on failure). Those jobs
  // are dedup'd as duplicates on later checks, so they'd otherwise never be
  // re-evaluated. `maybeNotifyJob`'s atomic claim keeps this exactly-once.
  try {
    const telegramThreshold = settings?.telegramThreshold ?? 70;
    const backlog = await prisma.job.findMany({
      where: {
        notified: false,
        status: { in: ["NEW", "READY", "APPLIED"] },
        aiScore: { not: null, gte: telegramThreshold },
      },
      orderBy: { firstSeenAt: "asc" },
      take: 10,
      select: { id: true },
    });
    for (const { id } of backlog) {
      const notify = await maybeNotifyJob(id);
      if (notify.sent) jobsBackfilled += 1;
      else if (notify.error) console.error(`[cron/check] backfill notify job ${id}: ${notify.error}`);
    }
  } catch (error) {
    console.error("[cron/check] notification backfill failed:", error);
  }

  return NextResponse.json({
    ok: errors.length === 0,
    feedsProcessed,
    jobsCreated,
    jobsDuplicated,
    jobsIgnored,
    jobsAiProcessed,
    jobsAiFailed,
    jobsNotified,
    jobsBackfilled,
    errors,
  });
}

async function createJob(
  feed: Feed,
  item: RssItem,
  rules: ScoringRule[],
  keywordThreshold: number
): Promise<Job> {
  const keywordScore = scoreJob(
    { title: item.title, description: item.description },
    rules
  );
  const belowThreshold = keywordScore < keywordThreshold;

  return prisma.job.create({
    data: {
      feedId: feed.id,
      platform: feed.platform,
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
}
