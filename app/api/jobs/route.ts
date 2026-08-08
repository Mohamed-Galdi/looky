import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listJobs } from "@/lib/jobs";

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
  minAiScore: z.coerce.number().int().min(0).optional(),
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

  const { jobs, total } = await listJobs(parsed.data);
  return NextResponse.json({ jobs, total, page: parsed.data.page, pageSize: parsed.data.pageSize });
}
