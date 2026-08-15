import { JobStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { telegramThresholdFor } from "@/lib/platforms/types";

const DAY_MS = 24 * 60 * 60 * 1000;

// Count jobs still awaiting review (not applied, not ignored/archived), across
// both platforms. Covers the pre-AI states (NEW/PROCESSING/AI_FAILED) plus READY
// once the AI pipeline exists — "New Jobs" means "needs my attention".
export async function getStatsOverview() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const upworkThreshold = telegramThresholdFor(settings, "upwork");
  const baaeedThreshold = telegramThresholdFor(settings, "baaeed");

  const unreviewed = [JobStatus.NEW, JobStatus.PROCESSING, JobStatus.AI_FAILED, JobStatus.READY];
  const since30d = new Date(Date.now() - 30 * DAY_MS);
  const startOfWeek = startOfWeekUtc();

  const [
    upworkNew,
    baaeedNew,
    upworkHigh,
    baaeedHigh,
    upworkApplied,
    baaeedApplied,
    upworkAvg,
    baaeedAvg,
  ] = await Promise.all([
    prisma.upworkJob.count({ where: { status: { in: unreviewed } } }),
    prisma.baaeedJob.count({ where: { status: { in: unreviewed } } }),
    prisma.upworkJob.count({
      where: { status: JobStatus.READY, aiScore: { gte: upworkThreshold } },
    }),
    prisma.baaeedJob.count({
      where: { status: JobStatus.READY, aiScore: { gte: baaeedThreshold } },
    }),
    prisma.upworkJob.count({
      where: { status: JobStatus.APPLIED, appliedAt: { gte: startOfWeek } },
    }),
    prisma.baaeedJob.count({
      where: { status: JobStatus.APPLIED, appliedAt: { gte: startOfWeek } },
    }),
    prisma.upworkJob.aggregate({
      _avg: { aiScore: true },
      _count: { aiScore: true },
      where: {
        status: { in: [JobStatus.READY, JobStatus.APPLIED] },
        firstSeenAt: { gte: since30d },
      },
    }),
    prisma.baaeedJob.aggregate({
      _avg: { aiScore: true },
      _count: { aiScore: true },
      where: {
        status: { in: [JobStatus.READY, JobStatus.APPLIED] },
        firstSeenAt: { gte: since30d },
      },
    }),
  ]);

  const upworkScored = upworkAvg._count.aiScore;
  const baaeedScored = baaeedAvg._count.aiScore;
  const totalScored = upworkScored + baaeedScored;
  const avgAiScore =
    totalScored > 0
      ? ((upworkAvg._avg.aiScore ?? 0) * upworkScored +
          (baaeedAvg._avg.aiScore ?? 0) * baaeedScored) /
        totalScored
      : null;

  return {
    newJobs: upworkNew + baaeedNew,
    highScore: upworkHigh + baaeedHigh,
    appliedThisWeek: upworkApplied + baaeedApplied,
    avgAiScore,
    upworkThreshold,
    baaeedThreshold,
  };
}

// Jobs discovered per day over the last 30 days across both platforms,
// including empty days, keyed by UTC date (YYYY-MM-DD).
export async function getDiscovered30d() {
  const since = new Date(Date.now() - 30 * DAY_MS);
  const [upwork, baaeed] = await Promise.all([
    prisma.upworkJob.findMany({
      where: { firstSeenAt: { gte: since } },
      select: { firstSeenAt: true },
    }),
    prisma.baaeedJob.findMany({
      where: { firstSeenAt: { gte: since } },
      select: { firstSeenAt: true },
    }),
  ]);

  const counts = new Map<string, number>();
  for (const job of [...upwork, ...baaeed]) {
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
  const [upwork, baaeed] = await Promise.all([
    prisma.upworkJob.groupBy({
      by: ["status"],
      where: { status: JobStatus.APPLIED },
      _count: { _all: true },
    }),
    prisma.baaeedJob.groupBy({
      by: ["status"],
      where: { status: JobStatus.APPLIED },
      _count: { _all: true },
    }),
  ]);

  const rows = [
    { platform: "upwork", count: upwork[0]?._count._all ?? 0 },
    { platform: "baaeed", count: baaeed[0]?._count._all ?? 0 },
  ].filter((row) => row.count > 0);

  return rows.sort((a, b) => b.count - a.count);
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
