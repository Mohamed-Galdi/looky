import { JobStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { telegramThresholdFor } from "@/lib/platforms/types";

const DAY_MS = 24 * 60 * 60 * 1000;

// Count jobs still awaiting review (not applied, not ignored/archived), across
// all platforms. Covers the pre-AI states (NEW/PROCESSING/AI_FAILED) plus READY
// once the AI pipeline exists — "New Jobs" means "needs my attention".
export async function getStatsOverview() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const upworkThreshold = telegramThresholdFor(settings, "upwork");
  const baaeedThreshold = telegramThresholdFor(settings, "baaeed");
  const wwrThreshold = telegramThresholdFor(settings, "wwr");
  const remotiveThreshold = telegramThresholdFor(settings, "remotive");
  const remoteokThreshold = telegramThresholdFor(settings, "remoteok");
  const himalayasThreshold = telegramThresholdFor(settings, "himalayas");
  const mostaqlThreshold = telegramThresholdFor(settings, "mostaql");

  const unreviewed = [JobStatus.NEW, JobStatus.PROCESSING, JobStatus.AI_FAILED, JobStatus.READY];
  const since30d = new Date(Date.now() - 30 * DAY_MS);
  const startOfWeek = startOfWeekUtc();

  const [
    upworkNew,
    baaeedNew,
    wwrNew,
    remotiveNew,
    remoteokNew,
    himalayasNew,
    mostaqlNew,
    upworkHigh,
    baaeedHigh,
    wwrHigh,
    remotiveHigh,
    remoteokHigh,
    himalayasHigh,
    mostaqlHigh,
    upworkApplied,
    baaeedApplied,
    wwrApplied,
    remotiveApplied,
    remoteokApplied,
    himalayasApplied,
    mostaqlApplied,
    upworkAvg,
    baaeedAvg,
    wwrAvg,
    remotiveAvg,
    remoteokAvg,
    himalayasAvg,
    mostaqlAvg,
  ] = await Promise.all([
    prisma.upworkJob.count({ where: { status: { in: unreviewed } } }),
    prisma.baaeedJob.count({ where: { status: { in: unreviewed } } }),
    prisma.wwrJob.count({ where: { status: { in: unreviewed } } }),
    prisma.remotiveJob.count({ where: { status: { in: unreviewed } } }),
    prisma.remoteOkJob.count({ where: { status: { in: unreviewed } } }),
    prisma.himalayasJob.count({ where: { status: { in: unreviewed } } }),
    prisma.mostaqlJob.count({ where: { status: { in: unreviewed } } }),
    prisma.upworkJob.count({
      where: { status: JobStatus.READY, aiScore: { gte: upworkThreshold } },
    }),
    prisma.baaeedJob.count({
      where: { status: JobStatus.READY, aiScore: { gte: baaeedThreshold } },
    }),
    prisma.wwrJob.count({
      where: { status: JobStatus.READY, aiScore: { gte: wwrThreshold } },
    }),
    prisma.remotiveJob.count({
      where: { status: JobStatus.READY, aiScore: { gte: remotiveThreshold } },
    }),
    prisma.remoteOkJob.count({
      where: { status: JobStatus.READY, aiScore: { gte: remoteokThreshold } },
    }),
    prisma.himalayasJob.count({ where: { status: JobStatus.READY, aiScore: { gte: himalayasThreshold } } }),
    prisma.mostaqlJob.count({ where: { status: JobStatus.READY, aiScore: { gte: mostaqlThreshold } } }),
    prisma.upworkJob.count({
      where: { status: JobStatus.APPLIED, appliedAt: { gte: startOfWeek } },
    }),
    prisma.baaeedJob.count({
      where: { status: JobStatus.APPLIED, appliedAt: { gte: startOfWeek } },
    }),
    prisma.wwrJob.count({
      where: { status: JobStatus.APPLIED, appliedAt: { gte: startOfWeek } },
    }),
    prisma.remotiveJob.count({
      where: { status: JobStatus.APPLIED, appliedAt: { gte: startOfWeek } },
    }),
    prisma.remoteOkJob.count({
      where: { status: JobStatus.APPLIED, appliedAt: { gte: startOfWeek } },
    }),
    prisma.himalayasJob.count({ where: { status: JobStatus.APPLIED, appliedAt: { gte: startOfWeek } } }),
    prisma.mostaqlJob.count({ where: { status: JobStatus.APPLIED, appliedAt: { gte: startOfWeek } } }),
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
    prisma.wwrJob.aggregate({
      _avg: { aiScore: true },
      _count: { aiScore: true },
      where: {
        status: { in: [JobStatus.READY, JobStatus.APPLIED] },
        firstSeenAt: { gte: since30d },
      },
    }),
    prisma.remotiveJob.aggregate({
      _avg: { aiScore: true },
      _count: { aiScore: true },
      where: {
        status: { in: [JobStatus.READY, JobStatus.APPLIED] },
        firstSeenAt: { gte: since30d },
      },
    }),
    prisma.remoteOkJob.aggregate({
      _avg: { aiScore: true },
      _count: { aiScore: true },
      where: {
        status: { in: [JobStatus.READY, JobStatus.APPLIED] },
        firstSeenAt: { gte: since30d },
      },
    }),
    prisma.himalayasJob.aggregate({ _avg: { aiScore: true }, _count: { aiScore: true }, where: { status: { in: [JobStatus.READY, JobStatus.APPLIED] }, firstSeenAt: { gte: since30d } } }),
    prisma.mostaqlJob.aggregate({ _avg: { aiScore: true }, _count: { aiScore: true }, where: { status: { in: [JobStatus.READY, JobStatus.APPLIED] }, firstSeenAt: { gte: since30d } } }),
  ]);

  const upworkScored = upworkAvg._count.aiScore;
  const baaeedScored = baaeedAvg._count.aiScore;
  const wwrScored = wwrAvg._count.aiScore;
  const remotiveScored = remotiveAvg._count.aiScore;
  const remoteokScored = remoteokAvg._count.aiScore;
  const himalayasScored = himalayasAvg._count.aiScore;
  const mostaqlScored = mostaqlAvg._count.aiScore;
  const totalScored = upworkScored + baaeedScored + wwrScored + remotiveScored + remoteokScored + himalayasScored + mostaqlScored;
  const avgAiScore =
    totalScored > 0
      ? ((upworkAvg._avg.aiScore ?? 0) * upworkScored +
          (baaeedAvg._avg.aiScore ?? 0) * baaeedScored +
          (wwrAvg._avg.aiScore ?? 0) * wwrScored +
          (remotiveAvg._avg.aiScore ?? 0) * remotiveScored +
          (remoteokAvg._avg.aiScore ?? 0) * remoteokScored +
          (himalayasAvg._avg.aiScore ?? 0) * himalayasScored +
          (mostaqlAvg._avg.aiScore ?? 0) * mostaqlScored) /
        totalScored
      : null;

  return {
    newJobs: upworkNew + baaeedNew + wwrNew + remotiveNew + remoteokNew + himalayasNew + mostaqlNew,
    highScore: upworkHigh + baaeedHigh + wwrHigh + remotiveHigh + remoteokHigh + himalayasHigh + mostaqlHigh,
    appliedThisWeek:
      upworkApplied + baaeedApplied + wwrApplied + remotiveApplied + remoteokApplied + himalayasApplied + mostaqlApplied,
    avgAiScore,
    upworkThreshold,
    baaeedThreshold,
    wwrThreshold,
    remotiveThreshold,
    remoteokThreshold,
    himalayasThreshold,
    mostaqlThreshold,
  };
}

// Jobs discovered per day over the last 30 days across all platforms,
// including empty days, keyed by UTC date (YYYY-MM-DD).
export async function getDiscovered30d() {
  const since = new Date(Date.now() - 30 * DAY_MS);
  const [upwork, baaeed, wwr, remotive, remoteok, himalayas, mostaql] = await Promise.all([
    prisma.upworkJob.findMany({
      where: { firstSeenAt: { gte: since } },
      select: { firstSeenAt: true },
    }),
    prisma.baaeedJob.findMany({
      where: { firstSeenAt: { gte: since } },
      select: { firstSeenAt: true },
    }),
    prisma.wwrJob.findMany({
      where: { firstSeenAt: { gte: since } },
      select: { firstSeenAt: true },
    }),
    prisma.remotiveJob.findMany({
      where: { firstSeenAt: { gte: since } },
      select: { firstSeenAt: true },
    }),
    prisma.remoteOkJob.findMany({
      where: { firstSeenAt: { gte: since } },
      select: { firstSeenAt: true },
    }),
    prisma.himalayasJob.findMany({ where: { firstSeenAt: { gte: since } }, select: { firstSeenAt: true } }),
    prisma.mostaqlJob.findMany({ where: { firstSeenAt: { gte: since } }, select: { firstSeenAt: true } }),
  ]);

  const counts = new Map<string, number>();
  for (const job of [...upwork, ...baaeed, ...wwr, ...remotive, ...remoteok, ...himalayas, ...mostaql]) {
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
  const [upwork, baaeed, wwr, remotive, remoteok, himalayas, mostaql] = await Promise.all([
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
    prisma.wwrJob.groupBy({
      by: ["status"],
      where: { status: JobStatus.APPLIED },
      _count: { _all: true },
    }),
    prisma.remotiveJob.groupBy({
      by: ["status"],
      where: { status: JobStatus.APPLIED },
      _count: { _all: true },
    }),
    prisma.remoteOkJob.groupBy({
      by: ["status"],
      where: { status: JobStatus.APPLIED },
      _count: { _all: true },
    }),
    prisma.himalayasJob.groupBy({ by: ["status"], where: { status: JobStatus.APPLIED }, _count: { _all: true } }),
    prisma.mostaqlJob.groupBy({ by: ["status"], where: { status: JobStatus.APPLIED }, _count: { _all: true } }),
  ]);

  const rows = [
    { platform: "upwork", count: upwork[0]?._count._all ?? 0 },
    { platform: "baaeed", count: baaeed[0]?._count._all ?? 0 },
    { platform: "wwr", count: wwr[0]?._count._all ?? 0 },
    { platform: "remotive", count: remotive[0]?._count._all ?? 0 },
    { platform: "remoteok", count: remoteok[0]?._count._all ?? 0 },
    { platform: "himalayas", count: himalayas[0]?._count._all ?? 0 },
    { platform: "mostaql", count: mostaql[0]?._count._all ?? 0 },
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
