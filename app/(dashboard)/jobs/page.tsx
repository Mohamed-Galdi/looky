import type { Metadata } from "next";
import type { Job } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { listJobs } from "@/lib/jobs";
import { JobsTable, type JobsTableJob } from "@/components/jobs/jobs-table";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "jobs" };

const PAGE_SIZE = 25;

export default async function JobsPage() {
  const [{ jobs, total }, feeds, settings] = await Promise.all([
    listJobs({ page: 1, pageSize: PAGE_SIZE }),
    prisma.feed.findMany({
      select: { platform: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.settings.findUnique({ where: { id: 1 } }),
  ]);

  const serialized = jobs.map(serializeJob);
  const platforms = feeds.map((feed) => ({ value: feed.platform, label: feed.name }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Jobs</h1>
        <p className="text-sm text-muted-foreground">
          Review discovered jobs, filter by status or platform, and mark them applied or ignored.
        </p>
      </div>

      <JobsTable
        initialJobs={serialized}
        initialTotal={total}
        pageSize={PAGE_SIZE}
        platforms={platforms}
        timezone={settings?.timezone ?? "UTC"}
      />
    </div>
  );
}

function serializeJob(job: Job & { feed: { name: string } | null }): JobsTableJob {
  return {
    id: job.id,
    title: job.title,
    platform: job.platform,
    url: job.url,
    publishedAt: job.publishedAt.toISOString(),
    lastSeenAt: job.lastSeenAt.toISOString(),
    keywordScore: job.keywordScore,
    aiScore: job.aiScore,
    status: job.status,
    notified: job.notified,
    appliedAt: job.appliedAt?.toISOString() ?? null,
    viewedAt: job.viewedAt?.toISOString() ?? null,
    feed: job.feed,
  };
}
