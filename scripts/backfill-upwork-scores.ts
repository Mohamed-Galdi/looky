import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { scoreJob } from "../lib/scoring/engine";
import { filterUpworkJob } from "../lib/platforms/filters";
import { parseUpworkFilters, keywordThresholdFor } from "../lib/platforms/types";
import { processJobWithAi } from "../lib/ai/pipeline";
import { maybeNotifyJob } from "../lib/telegram/notify";

// Recomputes stored keyword scores for existing Upwork jobs against the current
// (global) scoring rules + Upwork filters, re-gates their status, and AI-processes
// jobs that crossed the threshold. Fixes jobs ingested before rules existed.
async function main() {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

  const rules = await prisma.scoringRule.findMany({ where: { enabled: true } });
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const filters = parseUpworkFilters(settings?.upworkFilters);
  const keywordThreshold = keywordThresholdFor(settings, "upwork");
  let budget = settings?.maxJobsPerCheck ?? 10;

  const jobs = await prisma.upworkJob.findMany({ orderBy: { receivedAt: "asc" } });

  const summary = { total: jobs.length, scoreUpdated: 0, promoted: 0, demoted: 0, aiProcessed: 0, aiFailed: 0, notified: 0 };
  const details: string[] = [];

  for (const job of jobs) {
    const keywordScore = scoreJob({ title: job.title, description: job.description ?? "" }, rules);

    let status = job.status;
    let ignoreReason = job.ignoreReason;
    const isTerminal = job.status === "APPLIED" || job.status === "ARCHIVED";

    if (!isTerminal) {
      const filtered = filterUpworkJob(
        {
          title: job.title,
          description: job.description ?? "",
          jobType: job.jobType,
          budget: job.budget,
          budgetMax: job.budgetMax,
          skills: job.skills,
          clientRating: job.clientRating,
          clientPaymentVerified: job.clientPaymentVerified,
        },
        filters
      );

      if (!filtered.eligible) {
        status = "IGNORED";
        ignoreReason = "filter";
      } else if (keywordScore < keywordThreshold) {
        status = "IGNORED";
        ignoreReason = "low_score";
      } else {
        status = "NEW";
        ignoreReason = null;
      }
    }

    if (keywordScore !== job.keywordScore) summary.scoreUpdated += 1;
    if (status !== job.status && !isTerminal) {
      if (status === "NEW") summary.promoted += 1;
      else summary.demoted += 1;
    }

    await prisma.upworkJob.update({
      where: { id: job.id },
      data: { keywordScore, status, ignoreReason },
    });

    if (!isTerminal && status === "NEW" && job.status !== "NEW" && budget > 0) {
      budget -= 1;
      summary.aiProcessed += 1;
      const res = await processJobWithAi(job.id, "upwork");
      if (!res.ok) summary.aiFailed += 1;
      const notify = await maybeNotifyJob(job.id, "upwork");
      if (notify.sent) summary.notified += 1;
    }

    if (status !== job.status || keywordScore !== job.keywordScore) {
      details.push(`${status} (${ignoreReason ?? "-"}) kw=${keywordScore} :: ${job.title.slice(0, 70)}`);
    }
  }

  console.log("SUMMARY:", JSON.stringify(summary));
  console.log("DETAILS:\n" + details.join("\n"));
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
