import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { UpworkJob, WwrJob, RemotiveJob, RemoteOkJob, HimalayasJob, MostaqlJob } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { findJob, jobPublishedAt, jobUrl } from "@/lib/jobs";
import { isPlatformSlug, type PlatformSlug } from "@/lib/platforms/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/jobs/status-badge";
import { JobDetailActions } from "@/components/jobs/job-detail-actions";

export const dynamic = "force-dynamic";

async function resolveRoute(ctx: { params: Promise<{ platform: string; id: string }> }) {
  const { platform, id } = await ctx.params;
  const slug = platform.toLowerCase();
  return { platform: isPlatformSlug(slug) ? (slug as PlatformSlug) : null, id };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ platform: string; id: string }>;
}): Promise<Metadata> {
  const { platform, id } = await resolveRoute({ params });
  const job = platform ? await findJob(platform, id) : null;
  return { title: job?.title ?? "job" };
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ platform: string; id: string }>;
}) {
  const { platform, id } = await resolveRoute({ params });
  if (!platform) notFound();

  const job = await findJob(platform, id);
  if (!job) notFound();

  if (!job.viewedAt) {
    if (platform === "upwork") {
      await prisma.upworkJob.update({ where: { id }, data: { viewedAt: new Date() } }).catch(() => {});
    } else if (platform === "wwr") {
      await prisma.wwrJob.update({ where: { id }, data: { viewedAt: new Date() } }).catch(() => {});
    } else if (platform === "remotive") {
      await prisma.remotiveJob.update({ where: { id }, data: { viewedAt: new Date() } }).catch(() => {});
    } else if (platform === "remoteok") {
      await prisma.remoteOkJob.update({ where: { id }, data: { viewedAt: new Date() } }).catch(() => {});
    } else if (platform === "himalayas") {
      await prisma.himalayasJob.update({ where: { id }, data: { viewedAt: new Date() } }).catch(() => {});
    } else if (platform === "mostaql") {
      await prisma.mostaqlJob.update({ where: { id }, data: { viewedAt: new Date() } }).catch(() => {});
    } else {
      await prisma.baaeedJob.update({ where: { id }, data: { viewedAt: new Date() } }).catch(() => {});
    }
  }

  const [aiRuns] = await Promise.all([
    prisma.aiRun.findMany({
      where: { platform, jobId: id },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const latestRun = aiRuns[0];
  const isProcessing = job.status === "PROCESSING";
  const isFailed = job.status === "AI_FAILED";

  const originalUrl = jobUrl(job);

  return (
    <div className="w-full max-w-6xl space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href={`/jobs?platform=${platform}`}>
          <ArrowLeft />
          Back to jobs
        </Link>
      </Button>

      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={job.status} />
          <Badge variant="outline">{platformLabel(platform)}</Badge>
          {"company" in job && job.company && (
            <span className="text-sm font-medium text-muted-foreground">{job.company}</span>
          )}
          {"companyName" in job && job.companyName && (
            <span className="text-sm font-medium text-muted-foreground">{job.companyName}</span>
          )}
        </div>
        <h1 dir="auto" className="text-2xl font-semibold tracking-tight break-words">{job.title}</h1>
        <p className="text-sm text-muted-foreground">
          Published {formatDate(jobPublishedAt(job))} · Checked {formatDate(job.lastSeenAt)}
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Badge variant="secondary">Keyword score {job.keywordScore}</Badge>
          {job.aiScore !== null && (
            <Badge variant="secondary">AI score {job.aiScore}</Badge>
          )}
        </div>
      </div>

      {platform === "upwork" && (() => {
        const u = job as UpworkJob;
        return (
          <section className="grid gap-2 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Detail label="Job type" value={u.jobType ?? "—"} />
            <Detail
              label="Budget"
              value={
                typeof u.budget === "number"
                  ? `$${u.budget}${typeof u.budgetMax === "number" && u.budgetMax > u.budget ? `–$${u.budgetMax}` : ""}`
                  : "—"
              }
            />
            <Detail label="Experience" value={u.experienceLevel ?? "—"} />
            <Detail label="Duration" value={u.duration ?? "—"} />
            <Detail label="Connects" value={u.connects !== null ? String(u.connects) : "—"} />
            <Detail label="Hours/week" value={u.hoursPerWeek ?? "—"} />
            <Detail label="Client location" value={u.clientLocation ?? "—"} />
            <Detail
              label="Client"
              value={[
                u.clientRating !== null ? `★ ${u.clientRating}` : null,
                u.clientPaymentVerified === true ? "payment verified" : null,
              ]
                .filter(Boolean)
                .join(" · ") || "—"}
            />
            {Array.isArray(u.skills) && u.skills.length > 0 && (
              <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-4">
                <p className="text-xs font-medium text-muted-foreground">Skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {u.skills.map((skill: unknown, index: number) => (
                    <Badge key={index} variant="secondary">
                      {String(skill)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {platform === "wwr" && (() => {
        const w = job as WwrJob;
        return (
          <section className="grid gap-2 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Detail label="Category" value={w.category ?? "—"} />
            <Detail label="Type" value={w.type ?? "—"} />
            <Detail label="Region" value={w.region ?? "—"} />
            <Detail label="Country" value={w.country || "—"} />
            <Detail label="State" value={w.state || "—"} />
            <Detail label="Expires" value={w.expiresAt ? formatDate(w.expiresAt) : "—"} />
            {Array.isArray(w.skills) && w.skills.length > 0 && (
              <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-4">
                <p className="text-xs font-medium text-muted-foreground">Skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {w.skills.map((skill: unknown, index: number) => (
                    <Badge key={index} variant="secondary">
                      {String(skill)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {platform === "remotive" && (() => {
        const r = job as RemotiveJob;
        return (
          <section className="grid gap-2 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Detail label="Category" value={r.category ?? "—"} />
            <Detail label="Job type" value={r.jobType ?? "—"} />
            <Detail label="Salary" value={r.salary ?? "—"} />
            <Detail label="Location" value={r.candidateRequiredLocation ?? "—"} />
          </section>
        );
      })()}

      {platform === "remoteok" && (() => {
        const r = job as RemoteOkJob;
        const salary =
          r.salaryMin !== null && r.salaryMax !== null
            ? `$${r.salaryMin}–$${r.salaryMax}`
            : r.salaryMin !== null
              ? `from $${r.salaryMin}`
              : r.salaryMax !== null
                ? `up to $${r.salaryMax}`
                : "—";
        return (
          <section className="grid gap-2 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Detail label="Location" value={r.location ?? "—"} />
            <Detail label="Salary range" value={salary} />
            {Array.isArray(r.tags) && r.tags.length > 0 && (
              <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-4">
                <p className="text-xs font-medium text-muted-foreground">Tags</p>
                <div className="flex flex-wrap gap-1.5">
                  {r.tags.map((tag: unknown, index: number) => (
                    <Badge key={index} variant="secondary">
                      {String(tag)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {platform === "himalayas" && (() => {
        const h = job as HimalayasJob;
        const salary = h.minSalary !== null || h.maxSalary !== null
          ? `${h.minSalary ?? h.maxSalary}–${h.maxSalary ?? h.minSalary} ${h.currency ?? ""} ${h.salaryPeriod ?? "annual"}`
          : "—";
        const list = (value: unknown) => Array.isArray(value) ? value.map(String).join(", ") : "—";
        return <section className="grid gap-2 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Detail label="Employment type" value={h.employmentType ?? "—"} />
          <Detail label="Salary" value={salary} />
          <Detail label="Locations" value={list(h.locationRestrictions)} />
          <Detail label="Timezones" value={list(h.timezoneRestriction)} />
          <Detail label="Expires" value={h.expiresAt ? formatDate(h.expiresAt) : "—"} />
          <Detail label="Source" value="Himalayas" />
        </section>;
      })()}

      {platform === "mostaql" && (() => {
        const m = job as MostaqlJob;
        const budget = m.budgetMin !== null || m.budgetMax !== null
          ? `$${m.budgetMin ?? m.budgetMax}–$${m.budgetMax ?? m.budgetMin}`
          : "—";
        return <section className="grid gap-2 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Detail label="Budget" value={budget} />
          <Detail label="Delivery" value={m.deliveryDays !== null ? `${m.deliveryDays} days` : "—"} />
          <Detail label="Category" value={m.category ?? "—"} />
          <Detail label="Bids" value={m.bidCount !== null ? String(m.bidCount) : "—"} />
          {Array.isArray(m.skills) && m.skills.length > 0 && (
            <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-4">
              <p className="text-xs font-medium text-muted-foreground">Skills</p>
              <div className="flex flex-wrap gap-1.5">
                {m.skills.map((skill: unknown, index: number) => <Badge key={index} variant="secondary">{String(skill)}</Badge>)}
              </div>
            </div>
          )}
        </section>;
      })()}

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
        <JobDetailActions platform={platform} jobId={job.id} status={job.status} proposal={job.proposal} />
      </section>

      <div>
        <Button asChild variant="outline">
          <a href={originalUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink />
            Open Original
          </a>
        </Button>
      </div>

      {aiRuns.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium">AI run history</h2>
          <div className="flex flex-col gap-2">
            {aiRuns.map((run) => (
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

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="text-sm font-medium break-words">{value}</p>
    </div>
  );
}

function platformLabel(platform: PlatformSlug): string {
  if (platform === "upwork") return "Upwork";
  if (platform === "wwr") return "We Work Remotely";
  if (platform === "remotive") return "Remotive";
  if (platform === "remoteok") return "Remote OK";
  if (platform === "himalayas") return "Himalayas";
  if (platform === "mostaql") return "Mostaql";
  return "Baaeed";
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
