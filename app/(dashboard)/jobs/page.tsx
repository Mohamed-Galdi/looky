import type { Metadata } from "next";
import { prisma } from "@/lib/db/prisma";
import { listJobs, serializeJob } from "@/lib/jobs";
import { startOfTodayUtc } from "@/lib/dates";
import { isPlatformSlug, type PlatformSlug } from "@/lib/platforms/types";
import { JobsPlatformTabs } from "@/components/jobs/jobs-platform-tabs";
import { JobsTable } from "@/components/jobs/jobs-table";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "jobs" };

const PAGE_SIZE = 25;

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ platform?: string; dateFilter?: string }>;
}) {
  const params = await searchParams;
  const raw = params.platform?.toLowerCase() ?? "upwork";
  const platform: PlatformSlug = isPlatformSlug(raw) ? raw : "upwork";
  const dateFilter = params.dateFilter === "all" ? "all" : "today";

  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const timezone = settings?.timezone ?? "UTC";

  const { jobs, total } = await listJobs({
    platform,
    page: 1,
    pageSize: PAGE_SIZE,
    publishedAfter: dateFilter === "today" ? startOfTodayUtc(timezone) : undefined,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Jobs</h1>
        <p className="text-sm text-muted-foreground">
          Review discovered jobs per platform, filter by status, and mark them applied or ignored.
        </p>
      </div>

      <JobsPlatformTabs current={platform} />

      <JobsTable
        platform={platform}
        initialJobs={jobs.map((job) => serializeJob(platform, job))}
        initialTotal={total}
        initialDateFilter={dateFilter}
        pageSize={PAGE_SIZE}
        timezone={timezone}
      />
    </div>
  );
}
