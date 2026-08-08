import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@prisma/client";

export interface ListJobsParams {
  status?: string;
  platform?: string;
  minAiScore?: number;
  search?: string;
  page: number;
  pageSize: number;
}

export async function listJobs(params: ListJobsParams) {
  const { status, platform, minAiScore, search, page, pageSize } = params;

  const where: Prisma.JobWhereInput = {
    ...(status ? { status: status as Prisma.JobWhereInput["status"] } : {}),
    ...(platform ? { platform } : {}),
    ...(typeof minAiScore === "number" ? { aiScore: { gte: minAiScore } } : {}),
    ...(search ? { title: { contains: search, mode: "insensitive" as const } } : {}),
  };

  const [total, jobs] = await Promise.all([
    prisma.job.count({ where }),
    prisma.job.findMany({
      where,
      orderBy: [{ publishedAt: "desc" }, { lastSeenAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { feed: { select: { name: true } } },
    }),
  ]);

  return { jobs, total };
}
