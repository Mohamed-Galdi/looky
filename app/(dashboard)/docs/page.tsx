import type { Metadata } from "next";
import type { JobStatus } from "@prisma/client";
import {
  Archive,
  BellRing,
  Gauge,
  GitPullRequestArrow,
  Rss,
  Sparkles,
  TableProperties,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/jobs/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const STATUS_ROWS: { status: JobStatus; description: string }[] = [
  {
    status: "NEW",
    description:
      "Just fetched from an RSS feed and passed the keyword threshold. Waiting to be scored by the AI.",
  },
  {
    status: "PROCESSING",
    description: "AI scoring in progress. Currently AI runs synchronously, so you won't usually see this.",
  },
  {
    status: "READY",
    description:
      "Scored successfully by the AI — it now has a score, summary, and proposal. This is the state where you review and apply.",
  },
  {
    status: "APPLIED",
    description: "You marked the job as applied, for example after sending your proposal.",
  },
  {
    status: "IGNORED",
    description:
      "Below the keyword threshold (auto) or ignored by you manually. Hidden from the default view.",
  },
  {
    status: "AI_FAILED",
    description:
      "The AI call failed (bad model, quota, timeout…). The error is stored — use Regenerate to retry.",
  },
  {
    status: "ARCHIVED",
    description:
      "Older than the retention window, or archived manually. Hidden from the default view.",
  },
];

const PIPELINE_STEPS = [
  {
    icon: Rss,
    title: "Fetch feeds",
    text: "Every 10 minutes a scheduler calls the check endpoint, which pulls the latest items from all enabled feeds.",
  },
  {
    icon: TableProperties,
    title: "Deduplicate",
    text: "New items are matched against existing jobs so the same listing is never stored twice.",
  },
  {
    icon: Gauge,
    title: "Keyword scoring",
    text: "Each item is scored against your scoring rules. Items below the keyword threshold are ignored.",
  },
  {
    icon: Sparkles,
    title: "AI scoring",
    text: "Above-threshold jobs run through the AI pipeline, which generates a score, summary, and proposal based on your profile.",
  },
  {
    icon: BellRing,
    title: "Notify",
    text: "If the AI score reaches the Telegram threshold, you get exactly one message — never a duplicate.",
  },
  {
    icon: GitPullRequestArrow,
    title: "You review",
    text: "Review the ready jobs, read the summary and proposal, then mark them applied or ignored.",
  },
];

export const metadata: Metadata = { title: "docs" };

export default function DocsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">How Looky works</h1>
        <p className="text-sm text-muted-foreground">
          A short guide to the platform — the job statuses, the pipeline, scoring, and notifications.
        </p>
      </div>

      <Card id="statuses">
        <CardHeader>
          <CardTitle>Job statuses</CardTitle>
          <CardDescription>
            Every job moves through a lifecycle. Here&apos;s what each status means.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Status</TableHead>
                <TableHead>Meaning</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {STATUS_ROWS.map((row) => (
                <TableRow key={row.status}>
                  <TableCell>
                    <StatusBadge status={row.status} />
                  </TableCell>
                  <TableCell className="whitespace-normal">{row.description}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="mt-4 text-sm text-muted-foreground">
            The happy path is <strong className="font-medium text-foreground">New → Ready → Applied</strong>{" "}
            (or → Ignored). Everything else is a waiting or dead-end state.
          </p>
        </CardContent>
      </Card>

      <Card id="pipeline">
        <CardHeader>
          <CardTitle>The pipeline</CardTitle>
          <CardDescription>
            How a job goes from an RSS item to a ready proposal.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {PIPELINE_STEPS.map((step, index) => (
              <li key={step.title} className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <span className="flex size-6 items-center justify-center rounded-full bg-accent text-xs text-foreground">
                    {index + 1}
                  </span>
                  <step.icon className="size-4 text-muted-foreground" />
                  {step.title}
                </div>
                <p className="text-sm text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Scoring</CardTitle>
            <CardDescription>Two scores drive every decision.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <div>
              <p className="font-medium text-foreground">Keyword score</p>
              <p>
                The sum of your enabled scoring rules matched against the job title and description.
                Below the keyword threshold, a job is ignored and never reaches the AI.
              </p>
            </div>
            <div>
              <p className="font-medium text-foreground">AI score</p>
              <p>
                A 0–100 score generated by the AI model from your profile and the job content. It
                decides whether you get a Telegram notification and how highly a job ranks.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Telegram notifications</CardTitle>
            <CardDescription>Never miss a high-scoring job.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <div>
              <p className="font-medium text-foreground">Threshold</p>
              <p>
                Configured in Settings → Telegram. When a job&apos;s AI score first reaches the
                threshold, you get one message with the summary and a deep link to open the job.
              </p>
            </div>
            <div>
              <p className="font-medium text-foreground">Exactly once</p>
              <p>
                Each job is tracked with a notified flag, so re-running checks never double-send. A
                failed send is retried on the next check.
              </p>
            </div>
            <div>
              <p className="font-medium text-foreground">Backfill</p>
              <p>
                Jobs that crossed the threshold before Telegram was configured are backfilled by the
                next check run (up to 10 per run), so nothing is silently dropped.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>History retention</CardTitle>
          <CardDescription>
            Auto-archive old listings that disappeared from feeds, so they stop cluttering the list.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 text-sm text-muted-foreground lg:grid-cols-2">
          <div className="space-y-4">
            <div>
              <p className="font-medium text-foreground">How it works</p>
              <p>
                Set <strong className="font-medium">History retention (days)</strong> in{" "}
                Settings → General. A job is archived when it hasn&apos;t been seen in the feed for
                longer than that window — meaning the listing has effectively vanished. Leave it
                empty to keep everything forever.
              </p>
            </div>
            <div>
              <p className="font-medium text-foreground">Not automatic</p>
              <p>
                It only runs when you click the <Archive className="inline size-3.5" />{" "}
                <strong className="font-medium">Run maintenance</strong> button in Settings →
                General. There&apos;s no scheduler for it.
              </p>
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <p className="font-medium text-foreground">Nothing is deleted</p>
              <p>
                Archiving only flips the status to Archived — the job and all its AI history stay in
                the database, queryable under the Archived filter but hidden from default views.
              </p>
            </div>
            <div>
              <p className="font-medium text-foreground">Applied jobs are protected</p>
              <p>
                Jobs you marked as applied are never auto-archived, because they&apos;re your
                application history and feed the AI memory and dashboard stats. Only
                New/Processing/AI failed/Ready/Ignored jobs past the window get archived.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
