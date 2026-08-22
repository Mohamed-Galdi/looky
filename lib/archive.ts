import { JobStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

const DAY_MS = 24 * 60 * 60 * 1000;

// History retention (roadmap Phase 7): archive jobs that haven't been seen in
// their platform feed/source for longer than Settings.historyRetentionDays
// (null = keep forever). APPLIED jobs are deliberately left alone — they're your
// application history and feed the AI Memory pool (spec §7.6) and the
// dashboard's application stats; archiving them would silently shrink those.
// Nothing is deleted — an archived job stays queryable under the ARCHIVED filter.
export async function runRetentionArchive(): Promise<{
  retentionDays: number | null;
  archived: number;
}> {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const retentionDays = settings?.historyRetentionDays ?? null;

  if (!retentionDays || retentionDays <= 0) {
    return { retentionDays: null, archived: 0 };
  }

  const cutoff = new Date(Date.now() - retentionDays * DAY_MS);
  const where = {
    status: { notIn: [JobStatus.ARCHIVED, JobStatus.APPLIED] },
    lastSeenAt: { lt: cutoff },
  };

  const [upwork, baaeed, wwr, remotive, remoteok, himalayas, mostaql] = await Promise.all([
    prisma.upworkJob.updateMany({ where, data: { status: JobStatus.ARCHIVED } }),
    prisma.baaeedJob.updateMany({ where, data: { status: JobStatus.ARCHIVED } }),
    prisma.wwrJob.updateMany({ where, data: { status: JobStatus.ARCHIVED } }),
    prisma.remotiveJob.updateMany({ where, data: { status: JobStatus.ARCHIVED } }),
    prisma.remoteOkJob.updateMany({ where, data: { status: JobStatus.ARCHIVED } }),
    prisma.himalayasJob.updateMany({ where, data: { status: JobStatus.ARCHIVED } }),
    prisma.mostaqlJob.updateMany({ where, data: { status: JobStatus.ARCHIVED } }),
  ]);

  return {
    retentionDays,
    archived:
      upwork.count + baaeed.count + wwr.count + remotive.count + remoteok.count + himalayas.count + mostaql.count,
  };
}
