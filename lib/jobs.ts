import { prisma } from "@/lib/db/prisma";
import type {
  JobStatus,
  Prisma,
  BaaeedJob,
  WwrJob,
  RemotiveJob,
  RemoteOkJob,
  HimalayasJob,
  MostaqlJob,
} from "@prisma/client";
import type { PlatformSlug } from "@/lib/platforms/types";
import { freshestAllowedAtFor } from "@/lib/platforms/freshness";

// Shared JSON shape used by the jobs list API, the SSR jobs page and the
// client-side jobs table. Because the platforms store slightly different
// fields, every layer must normalize through serializeJob rather than passing
// raw model rows to the client.

// Platform-dispatch helpers. Jobs live in platform tables with the same shared
// shape; these helpers pick the right model so the AI pipeline, notify, stats,
// archive and API routes stay platform-aware without duplicating logic.

export type AnyJob = BaaeedJob | WwrJob | RemotiveJob | RemoteOkJob | HimalayasJob | MostaqlJob;

export function jobUrl(job: AnyJob): string {
  return job.url;
}

export function jobPublishedAt(job: AnyJob): Date {
  return job.publishedAt;
}

export async function findJob(
  platform: PlatformSlug,
  id: string
): Promise<AnyJob | null> {
  if (platform === "wwr") {
    return prisma.wwrJob.findUnique({ where: { id } });
  }
  if (platform === "remotive") {
    return prisma.remotiveJob.findUnique({ where: { id } });
  }
  if (platform === "remoteok") {
    return prisma.remoteOkJob.findUnique({ where: { id } });
  }
  if (platform === "himalayas") return prisma.himalayasJob.findUnique({ where: { id } });
  if (platform === "mostaql") return prisma.mostaqlJob.findUnique({ where: { id } });
  return prisma.baaeedJob.findUnique({ where: { id } });
}

// Fields every platform job table shares, so updateJob can stay platform-agnostic.
export interface JobUpdateData {
  status?: JobStatus;
  appliedAt?: Date | null;
  viewedAt?: Date | null;
  ignoreReason?: string | null;
  proposal?: string | null;
  aiScore?: number | null;
  summary?: string | null;
  reasoning?: string | null;
}

export async function updateJob(
  platform: PlatformSlug,
  id: string,
  data: JobUpdateData
) {
  if (platform === "wwr") {
    return prisma.wwrJob.update({ where: { id }, data });
  }
  if (platform === "remotive") {
    return prisma.remotiveJob.update({ where: { id }, data });
  }
  if (platform === "remoteok") {
    return prisma.remoteOkJob.update({ where: { id }, data });
  }
  if (platform === "himalayas") return prisma.himalayasJob.update({ where: { id }, data });
  if (platform === "mostaql") return prisma.mostaqlJob.update({ where: { id }, data });
  return prisma.baaeedJob.update({ where: { id }, data });
}

export async function countJobs(
  platform: PlatformSlug,
  where: Prisma.BaaeedJobWhereInput
) {
  if (platform === "wwr") {
    return prisma.wwrJob.count({ where: where as Prisma.WwrJobWhereInput });
  }
  if (platform === "remotive") {
    return prisma.remotiveJob.count({ where: where as Prisma.RemotiveJobWhereInput });
  }
  if (platform === "remoteok") {
    return prisma.remoteOkJob.count({ where: where as Prisma.RemoteOkJobWhereInput });
  }
  if (platform === "himalayas") return prisma.himalayasJob.count({ where: where as Prisma.HimalayasJobWhereInput });
  if (platform === "mostaql") return prisma.mostaqlJob.count({ where: where as Prisma.MostaqlJobWhereInput });
  return prisma.baaeedJob.count({ where });
}

export interface ListJobsParams {
  platform: PlatformSlug;
  status?: string;
  minAiScore?: number;
  search?: string;
  publishedAfter?: Date;
  page: number;
  pageSize: number;
}

export async function listJobs(params: ListJobsParams) {
  const { platform, status, minAiScore, search, publishedAfter, page, pageSize } = params;

  const where: Prisma.BaaeedJobWhereInput = {
    // ARCHIVED is hidden from default views (spec §4.1) — only visible when
    // explicitly chosen via the status filter.
    ...(status ? { status: status as JobStatus } : { status: { not: "ARCHIVED" as JobStatus } }),
    ...(typeof minAiScore === "number" ? { aiScore: { gte: minAiScore } } : {}),
    ...(search ? { title: { contains: search, mode: "insensitive" as const } } : {}),
  };

  if (publishedAfter) {
    where.publishedAt = { gte: publishedAfter };
  }

  // Every platform also hides listings older than its freshness ceiling so
  // stale postings never surface, however recently they were seen.
  where.AND = [{ publishedAt: { gte: freshestAllowedAtFor(platform) } }];

  if (platform === "wwr") {
    const wwrWhere = where as Prisma.WwrJobWhereInput;
    const [total, jobs] = await Promise.all([
      prisma.wwrJob.count({ where: wwrWhere }),
      prisma.wwrJob.findMany({
        where: wwrWhere,
        orderBy: [{ publishedAt: "desc" }, { lastSeenAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { jobs, total };
  }

  if (platform === "remotive") {
    const remotiveWhere = where as Prisma.RemotiveJobWhereInput;
    const [total, jobs] = await Promise.all([
      prisma.remotiveJob.count({ where: remotiveWhere }),
      prisma.remotiveJob.findMany({
        where: remotiveWhere,
        orderBy: [{ publishedAt: "desc" }, { lastSeenAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { jobs, total };
  }

  if (platform === "remoteok") {
    const remoteokWhere = where as Prisma.RemoteOkJobWhereInput;
    const [total, jobs] = await Promise.all([
      prisma.remoteOkJob.count({ where: remoteokWhere }),
      prisma.remoteOkJob.findMany({
        where: remoteokWhere,
        orderBy: [{ publishedAt: "desc" }, { lastSeenAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { jobs, total };
  }

  if (platform === "himalayas") {
    const himalayasWhere = where as Prisma.HimalayasJobWhereInput;
    const [total, jobs] = await Promise.all([
      prisma.himalayasJob.count({ where: himalayasWhere }),
      prisma.himalayasJob.findMany({ where: himalayasWhere, orderBy: [{ publishedAt: "desc" }, { lastSeenAt: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    return { jobs, total };
  }

  if (platform === "mostaql") {
    const mostaqlWhere = where as Prisma.MostaqlJobWhereInput;
    const [total, jobs] = await Promise.all([
      prisma.mostaqlJob.count({ where: mostaqlWhere }),
      prisma.mostaqlJob.findMany({ where: mostaqlWhere, orderBy: [{ publishedAt: "desc" }, { lastSeenAt: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    return { jobs, total };
  }

  const [total, jobs] = await Promise.all([
    prisma.baaeedJob.count({ where }),
    prisma.baaeedJob.findMany({
      where,
      orderBy: [{ publishedAt: "desc" }, { lastSeenAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { jobs, total };
}

export interface JobsTableJob {
  id: string;
  title: string;
  platform: PlatformSlug;
  url: string;
  publishedAt: string;
  lastSeenAt: string;
  keywordScore: number;
  aiScore: number | null;
  status: JobStatus;
  notified: boolean;
  appliedAt: string | null;
  viewedAt: string | null;
  meta: string | null;
}

export function serializeJob(platform: PlatformSlug, job: AnyJob): JobsTableJob {
  return {
    id: job.id,
    title: job.title,
    platform,
    url: jobUrl(job),
    publishedAt: jobPublishedAt(job).toISOString(),
    lastSeenAt: job.lastSeenAt.toISOString(),
    keywordScore: job.keywordScore,
    aiScore: job.aiScore,
    status: job.status,
    notified: job.notified,
    appliedAt: job.appliedAt?.toISOString() ?? null,
    viewedAt: job.viewedAt?.toISOString() ?? null,
    meta: formatJobMeta(job),
  };
}

function formatJobMeta(job: AnyJob): string | null {
  if ("companyName" in job) return job.companyName ?? null;
  if ("budgetMin" in job) {
    const parts: string[] = [];
    if (job.company) parts.push(job.company);
    if (job.budgetMin !== null || job.budgetMax !== null) parts.push(`$${job.budgetMin ?? job.budgetMax}–$${job.budgetMax ?? job.budgetMin}`);
    return parts.length ? parts.join(" · ") : null;
  }
  return job.company ?? null;
}
