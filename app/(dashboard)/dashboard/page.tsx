import type { Metadata } from "next";
import { CheckCircle2, Flame, Gauge, Inbox } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  JobsOverTimeChart,
} from "@/components/dashboard/jobs-over-time-chart";
import {
  ApplicationsByPlatformChart,
} from "@/components/dashboard/applications-by-platform-chart";
import {
  getApplicationsByPlatform,
  getDiscovered30d,
  getStatsOverview,
} from "@/lib/stats";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "dashboard" };

export default async function DashboardPage() {
  const [overview, discovered, applications] = await Promise.all([
    getStatsOverview(),
    getDiscovered30d(),
    getApplicationsByPlatform(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Overview of the jobs you&apos;ve discovered and reviewed.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="New Jobs"
          value={overview.newJobs}
          hint="awaiting review"
          icon={Inbox}
        />
        <StatCard
          label="High Score"
          value={overview.highScore}
          hint={`AI score \u2265 ${overview.upworkThreshold} upwork / ${overview.baaeedThreshold} baaeed / ${overview.wwrThreshold} wwr / ${overview.remotiveThreshold} remotive / ${overview.remoteokThreshold} remoteok / ${overview.himalayasThreshold} himalayas`}
          icon={Flame}
        />
        <StatCard
          label="Applied"
          value={overview.appliedThisWeek}
          hint="this week"
          icon={CheckCircle2}
        />
        <StatCard
          label="Avg AI"
          value={overview.avgAiScore === null ? "—" : `${Math.round(overview.avgAiScore)}%`}
          hint="last 30 days"
          icon={Gauge}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Jobs discovered</CardTitle>
            <CardDescription>New jobs found per day over the last 30 days</CardDescription>
          </CardHeader>
          <CardContent>
            <JobsOverTimeChart data={discovered} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Applications per platform</CardTitle>
            <CardDescription>Jobs you marked as applied, grouped by platform</CardDescription>
          </CardHeader>
          <CardContent>
            <ApplicationsByPlatformChart data={applications} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
