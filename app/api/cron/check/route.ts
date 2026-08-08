import { NextRequest, NextResponse } from "next/server";
import type { Feed, ScoringRule } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { loadFeed } from "@/lib/rss/fetcher";
import { matchExistingJob, normalizeTitle } from "@/lib/dedupe/matcher";
import { scoreJob } from "@/lib/scoring/engine";
import type { RssItem } from "@/lib/rss/parser";

const DEFAULT_KEYWORD_THRESHOLD = 30;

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

  const now = new Date();
  const errors: RunError[] = [];
  let feedsProcessed = 0;
  let jobsCreated = 0;
  let jobsDuplicated = 0;
  let jobsIgnored = 0;

  for (const feed of feeds) {
    try {
      const { items } = await loadFeed(feed.rssUrl);
      let created = 0;
      let duplicated = 0;

      for (const item of items) {
        const existing = await matchExistingJob(feed.id, item);
        if (existing) {
          duplicated += 1;
        } else {
          const ignored = await createJob(feed, item, scoringRules, keywordThreshold);
          created += 1;
          if (ignored) jobsIgnored += 1;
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

  return NextResponse.json({
    ok: errors.length === 0,
    feedsProcessed,
    jobsCreated,
    jobsDuplicated,
    jobsIgnored,
    errors,
  });
}

async function createJob(
  feed: Feed,
  item: RssItem,
  rules: ScoringRule[],
  keywordThreshold: number
): Promise<boolean> {
  const keywordScore = scoreJob(
    { title: item.title, description: item.description },
    rules
  );
  const belowThreshold = keywordScore < keywordThreshold;

  await prisma.job.create({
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

  return belowThreshold;
}
