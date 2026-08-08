import { JobStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

const DEFAULT_TELEGRAM_THRESHOLD = 70;
const DAY_MS = 24 * 60 * 60 * 1000;

async function getTelegramThreshold() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  return settings?.telegramThreshold ?? DEFAULT_TELEGRAM_THRESHOLD;
}

// Count jobs still awaiting review (not applied, not ignored/archived).
// Covers the pre-AI states (NEW/PROCESSING/AI_FAILED) plus READY once the AI
// pipeline exists — "New Jobs" means "needs my attention".
export async function getStatsOverview() {
  const telegramThreshold = await getTelegramThreshold();

  const unreviewed = [JobStatus.NEW, JobStatus.PROCESSING, JobStatus.AI_FAILED, JobStatus.READY];
  const since30d = new Date(Date.now() - 30 * DAY_MS);
  const startOfWeek = startOfWeekUtc();

  const [newJobs, highScore, appliedThisWeek, avgAiScore] = await Promise.all([
    prisma.job.count({ where: { status: { in: unreviewed } } }),
    prisma.job.count({
      where: { status: JobStatus.READY, aiScore: { gte: telegramThreshold } },
    }),
    prisma.job.count({ where: { status: JobStatus.APPLIED, appliedAt: { gte: startOfWeek } } }),
    prisma.job.aggregate({
      _avg: { aiScore: true },
      where: {
        status: { in: [JobStatus.READY, JobStatus.APPLIED] },
        firstSeenAt: { gte: since30d },
      },
    }),
  ]);

  return {
    newJobs,
    highScore,
    appliedThisWeek,
    avgAiScore: avgAiScore._avg.aiScore ?? null,
    telegramThreshold,
  };
}

// Jobs discovered per day over the last 30 days, including empty days, keyed by
// UTC date (YYYY-MM-DD).
export async function getDiscovered30d() {
  const since = new Date(Date.now() - 30 * DAY_MS);
  const jobs = await prisma.job.findMany({
    where: { firstSeenAt: { gte: since } },
    select: { firstSeenAt: true },
  });

  const counts = new Map<string, number>();
  for (const job of jobs) {
    const key = job.firstSeenAt.toISOString().slice(0, 10);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const result: { date: string; count: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const key = new Date(Date.now() - i * DAY_MS).toISOString().slice(0, 10);
    result.push({ date: key, count: counts.get(key) ?? 0 });
  }
  return result;
}

// Applications grouped by platform, most applied first.
export async function getApplicationsByPlatform() {
  const rows = await prisma.job.groupBy({
    by: ["platform"],
    where: { status: JobStatus.APPLIED },
    _count: { _all: true },
    orderBy: { _count: { platform: "desc" } },
  });

  return rows.map((row) => ({ platform: row.platform, count: row._count._all }));
}

// Monday 00:00 UTC of the current week. Good enough for a "this week" stat;
// exact local-midnight boundaries would need a timezone-aware calculation.
function startOfWeekUtc() {
  const now = new Date();
  const day = now.getUTCDay();
  const diff = (day + 6) % 7;
  now.setUTCDate(now.getUTCDate() - diff);
  now.setUTCHours(0, 0, 0, 0);
  return now;
}
