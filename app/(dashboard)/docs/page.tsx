import type { Metadata } from "next";
import type { JobStatus } from "@prisma/client";
import {
  Archive,
  BellRing,
  Gauge,
  GitPullRequestArrow,
  MessageSquareText,
  Rss,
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
      "Fetched from a platform source and passed that platform's keyword threshold — waiting for your review. If it scored high enough you already got a Telegram ping.",
  },
  {
    status: "APPLIED",
    description: "You marked the job as applied, for example after sending your proposal.",
  },
  {
    status: "IGNORED",
    description:
      "Scored below its platform threshold (automatic, reason \"low_score\") or ignored by you manually. Hidden from the default view.",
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
    title: "Fetch sources",
    text: "Every hour a scheduler calls the check endpoint, which pulls the latest items from each platform's source — RSS feeds, public APIs, or scraped listings.",
  },
  {
    icon: TableProperties,
    title: "Deduplicate",
    text: "New items are matched against existing jobs so the same listing is never stored twice.",
  },
  {
    icon: Gauge,
    title: "Keyword scoring",
    text: "Each item is scored against your global scoring rules. Items below their platform's threshold are stored as Ignored and never bother you.",
  },
  {
    icon: BellRing,
    title: "Store & notify",
    text: "Above-threshold jobs are stored as New and ping Telegram immediately — no AI is spent at ingest. Each job notifies exactly once.",
  },
  {
    icon: GitPullRequestArrow,
    title: "You review",
    text: "Open the jobs you care about, read the listing, and decide whether they're worth pursuing.",
  },
  {
    icon: MessageSquareText,
    title: "Generate proposals on demand",
    text: "On the job page, pick one of the free models managed in Settings → Proposal Models and generate a proposal. Refine it conversationally, then apply on the platform yourself.",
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
            The happy path is{" "}
            <strong className="font-medium text-foreground">New → Applied</strong> (or →
            Ignored). Everything else is a waiting or dead-end state.
          </p>
        </CardContent>
      </Card>

      <Card id="pipeline">
        <CardHeader>
          <CardTitle>The pipeline</CardTitle>
          <CardDescription>
            How a job goes from a platform listing to a sent proposal.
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
            <CardDescription>One score drives every decision.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <div>
              <p className="font-medium text-foreground">Keyword score</p>
              <p>
                The sum of your enabled scoring rules matched against the job title and description.
                It&apos;s computed once at ingest: at or above the platform&apos;s threshold the job
                is kept as New and you get pinged; below it the job goes straight to Ignored.
              </p>
            </div>
            <div>
              <p className="font-medium text-foreground">Per-platform thresholds</p>
              <p>
                Each platform has its own notify threshold (Settings → Thresholds), because a score
                of 30 means different things on Mostaql than on Remote OK.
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
              <p className="font-medium text-foreground">Thresholds</p>
              <p>
                Configured per platform in Settings → Thresholds. When a new job&apos;s keyword
                score first reaches its platform threshold, you get one message with the title and a
                deep link to open the job.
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
                Jobs that qualify but weren&apos;t notified yet — for example after lowering a
                threshold or before Telegram was configured — are backfilled by the next check run
                (a few per platform per run), so nothing is silently dropped.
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
                Settings → General. A job is archived when it hasn&apos;t been seen in its source
                for longer than that window — meaning the listing has effectively vanished. Leave it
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
                Archiving only flips the status to Archived — the job and its proposal thread stay in
                the database, queryable under the Archived filter but hidden from default views.
              </p>
            </div>
            <div>
              <p className="font-medium text-foreground">Applied jobs are protected</p>
              <p>
                Jobs you marked as applied are never auto-archived, because they&apos;re your
                application history and feed the AI memory and dashboard stats. Only
                New/Ignored jobs past the window get archived.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
