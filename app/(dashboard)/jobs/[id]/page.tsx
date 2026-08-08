import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { prisma } from "@/lib/db/prisma";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/jobs/status-badge";

export const dynamic = "force-dynamic";

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const job = await prisma.job.findUnique({
    where: { id },
    include: { feed: { select: { name: true, platform: true } } },
  });

  if (!job) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/jobs">
          <ArrowLeft />
          Back to jobs
        </Link>
      </Button>

      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={job.status} />
          <span className="text-sm font-medium text-muted-foreground">
            {job.feed?.name ?? job.platform}
          </span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{job.title}</h1>
        <p className="text-sm text-muted-foreground">
          Published {formatDate(job.publishedAt)} · Checked {formatDate(job.lastSeenAt)}
        </p>
      </div>

      <div className="prose prose-sm max-w-none whitespace-pre-wrap text-sm text-muted-foreground">
        {job.description}
      </div>

      <div className="flex gap-2">
        <Button asChild variant="outline">
          <a href={job.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink />
            Open Original
          </a>
        </Button>
      </div>

      <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        AI summary, proposal, and scoring details arrive in a later phase.
      </div>
    </div>
  );
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
