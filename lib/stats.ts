import { JobStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { thresholdFor, PLATFORMS } from "@/lib/platforms/types";

const DAY_MS = 24 * 60 * 60 * 1000;

// Dashboard overview (pipeline v2). "New Jobs" = stored jobs still awaiting a
// human decision (status NEW). "Notified" = jobs that pinged Telegram (score
// ≥ the platform threshold). No AI score exists anymore at ingest.
export async function getStatsOverview() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const thresholds = Object.fromEntries(
    PLATFORMS.map((p) => [p, thresholdFor(settings, p)])
  ) as Record<(typeof PLATFORMS)[number], number>;

  const startOfWeek = startOfWeekUtc();

  const [
    baaeedNew,
    wwrNew,
    remotiveNew,
    remoteokNew,
    himalayasNew,
    mostaqlNew,
    baaeedNotified,
    wwrNotified,
    remotiveNotified,
    remoteokNotified,
    himalayasNotified,
    mostaqlNotified,
    baaeedApplied,
    wwrApplied,
    remotiveApplied,
    remoteokApplied,
    himalayasApplied,
    mostaqlApplied,
  ] = await Promise.all([
    prisma.baaeedJob.count({ where: { status: JobStatus.NEW } }),
    prisma.wwrJob.count({ where: { status: JobStatus.NEW } }),
    prisma.remotiveJob.count({ where: { status: JobStatus.NEW } }),
    prisma.remoteOkJob.count({ where: { status: JobStatus.NEW } }),
    prisma.himalayasJob.count({ where: { status: JobStatus.NEW } }),
    prisma.mostaqlJob.count({ where: { status: JobStatus.NEW } }),
    prisma.baaeedJob.count({
      where: { notified: true, keywordScore: { gte: thresholds.baaeed } },
    }),
    prisma.wwrJob.count({
      where: { notified: true, keywordScore: { gte: thresholds.wwr } },
    }),
    prisma.remotiveJob.count({
      where: { notified: true, keywordScore: { gte: thresholds.remotive } },
    }),
    prisma.remoteOkJob.count({
      where: { notified: true, keywordScore: { gte: thresholds.remoteok } },
    }),
    prisma.himalayasJob.count({ where: { notified: true, keywordScore: { gte: thresholds.himalayas } } }),
    prisma.mostaqlJob.count({ where: { notified: true, keywordScore: { gte: thresholds.mostaql } } }),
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
  ]);

  return {
    newJobs: baaeedNew + wwrNew + remotiveNew + remoteokNew + himalayasNew + mostaqlNew,
    notified:
      baaeedNotified +
      wwrNotified +
      remotiveNotified +
      remoteokNotified +
      himalayasNotified +
      mostaqlNotified,
    appliedThisWeek:
      baaeedApplied + wwrApplied + remotiveApplied + remoteokApplied + himalayasApplied + mostaqlApplied,
    baaeedThreshold: thresholds.baaeed,
    wwrThreshold: thresholds.wwr,
    remotiveThreshold: thresholds.remotive,
    remoteokThreshold: thresholds.remoteok,
    himalayasThreshold: thresholds.himalayas,
    mostaqlThreshold: thresholds.mostaql,
  };
}

// Jobs discovered per day over the last 30 days across all platforms,
// including empty days, keyed by UTC date (YYYY-MM-DD).
export async function getDiscovered30d() {
  const since = new Date(Date.now() - 30 * DAY_MS);
  const [baaeed, wwr, remotive, remoteok, himalayas, mostaql] = await Promise.all([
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
  for (const job of [...baaeed, ...wwr, ...remotive, ...remoteok, ...himalayas, ...mostaql]) {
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
  const [baaeed, wwr, remotive, remoteok, himalayas, mostaql] = await Promise.all([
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
