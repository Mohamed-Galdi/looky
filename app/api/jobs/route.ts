import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listJobs, serializeJob } from "@/lib/jobs";
import { isPlatformSlug, type PlatformSlug } from "@/lib/platforms/types";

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
  platform: z.string().trim().min(1),
  status: z.enum(jobStatuses).optional(),
  minAiScore: z.coerce.number().int().min(0).optional(),
  search: z.string().trim().optional(),
  publishedAfter: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(25),
});

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const parsed = jobsQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  }

  const platform = parsed.data.platform.toLowerCase();
  if (!isPlatformSlug(platform)) {
    return NextResponse.json({ error: "Unsupported platform" }, { status: 400 });
  }

  const { jobs, total } = await listJobs({
    ...parsed.data,
    platform,
    publishedAfter: parsed.data.publishedAfter ? new Date(parsed.data.publishedAfter) : undefined,
  });
  const slug = platform as PlatformSlug;
  return NextResponse.json({
    jobs: jobs.map((job) => serializeJob(slug, job)),
    total,
    page: parsed.data.page,
    pageSize: parsed.data.pageSize,
  });
}
