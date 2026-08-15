import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { prisma } from "@/lib/db/prisma";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/jobs/status-badge";
import { JobDetailActions } from "@/components/jobs/job-detail-actions";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const job = await prisma.job.findUnique({ where: { id }, select: { title: true } });
  return { title: job?.title ?? "job" };
}

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const job = await prisma.job.findUnique({
    where: { id },
    include: {
      feed: { select: { name: true, platform: true } },
      aiRuns: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!job) notFound();

  if (!job.viewedAt) {
    await prisma.job.update({ where: { id }, data: { viewedAt: new Date() } }).catch(() => {});
  }

  const latestRun = job.aiRuns[0];
  const isProcessing = job.status === "PROCESSING";
  const isFailed = job.status === "AI_FAILED";

  return (
    <div className="w-full max-w-6xl space-y-6">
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
        <h1 dir="auto" className="text-2xl font-semibold tracking-tight break-words">{job.title}</h1>
        <p className="text-sm text-muted-foreground">
          Published {formatDate(job.publishedAt)} · Checked {formatDate(job.lastSeenAt)}
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Badge variant="secondary">Keyword score {job.keywordScore}</Badge>
          {job.aiScore !== null && (
            <Badge variant="secondary">AI score {job.aiScore}</Badge>
          )}
        </div>
      </div>

      {isProcessing && (
        <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          AI scoring is in progress — refresh shortly.
        </div>
      )}

      {isFailed && (
        <div className="flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-4">
          <p className="text-sm font-medium text-destructive">AI processing failed</p>
          <p className="text-sm text-muted-foreground">
            {latestRun?.errorMessage ?? "Unknown error — check the AI run history."}
          </p>
          <p className="text-xs text-muted-foreground">
            Use “Regenerate Proposal” below to retry.
          </p>
        </div>
      )}

      {!isProcessing && !isFailed && (
        <>
          <section className="space-y-1">
            <h2 className="text-sm font-medium">Original Description</h2>
            <div
              dir="auto"
              className="prose prose-sm max-w-none whitespace-pre-wrap text-sm text-muted-foreground break-words [unicode-bidi:plaintext]"
            >
              {job.description}
            </div>
          </section>

          {job.summary !== null && (
            <section className="space-y-1">
              <h2 className="text-sm font-medium">AI Summary</h2>
              <p dir="auto" className="whitespace-pre-wrap text-sm break-words [unicode-bidi:plaintext]">
                {job.summary}
              </p>
            </section>
          )}

          {job.reasoning !== null && (
            <section className="space-y-1">
              <h2 className="text-sm font-medium">Why this scored high</h2>
              <p
                dir="auto"
                className="whitespace-pre-wrap text-sm text-muted-foreground break-words [unicode-bidi:plaintext]"
              >
                {job.reasoning}
              </p>
            </section>
          )}
        </>
      )}

      <section className="flex flex-col gap-2">
        <JobDetailActions jobId={job.id} status={job.status} proposal={job.proposal} />
      </section>

      <div>
        <Button asChild variant="outline">
          <a href={job.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink />
            Open Original
          </a>
        </Button>
      </div>

      {job.aiRuns.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium">AI run history</h2>
          <div className="flex flex-col gap-2">
            {job.aiRuns.map((run) => (
              <div
                key={run.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm"
              >
                <Badge variant={run.success ? "secondary" : "destructive"}>
                  {run.success ? "Success" : "Failed"}
                </Badge>
                <span className="font-mono text-xs">{run.model}</span>
                <span className="text-muted-foreground">{formatDate(run.createdAt)}</span>
                {run.parsedScore !== null && <span>Score {run.parsedScore}</span>}
                <span className="text-muted-foreground">
                  {run.latencyMs !== null ? `${run.latencyMs}ms` : "—"}
                </span>
                {run.errorMessage && (
                  <span className="w-full text-xs text-destructive">{run.errorMessage}</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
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
