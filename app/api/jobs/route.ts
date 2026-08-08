import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";

const jobStatuses = [
  "NEW",
  "PROCESSING",
  "AI_FAILED",
  "READY",
  "APPLIED",
  "IGNORED",
  "ARCHIVED",
] as const;

const jobsQuerySchema = z.object({
  status: z.enum(jobStatuses).optional(),
  platform: z.string().trim().optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(25),
});

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const parsed = jobsQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  }

  const { status, platform, search, page, pageSize } = parsed.data;

  const where = {
    ...(status ? { status } : {}),
    ...(platform ? { platform } : {}),
    ...(search
      ? { title: { contains: search, mode: "insensitive" as const } }
      : {}),
  };

  const [total, jobs] = await Promise.all([
    prisma.job.count({ where }),
    prisma.job.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { feed: { select: { name: true, platform: true } } },
    }),
  ]);

  return NextResponse.json({ jobs, total, page, pageSize });
}
