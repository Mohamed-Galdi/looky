import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { isPlatformSlug, type PlatformSlug } from "@/lib/platforms/types";
import { processJobWithAi } from "@/lib/ai/pipeline";
import { maybeNotifyJob } from "@/lib/telegram/notify";

export const dynamic = "force-dynamic";

// Re-runs the AI pipeline for one job (spec §8). Creates a new AiRun row and
// updates the job's pointer fields — the previous AiRun stays for the audit trail.
export async function POST(
  _request: NextRequest,
  ctx: { params: Promise<{ platform: string; id: string }> }
) {
  const { platform, id } = await ctx.params;
  const slug = platform.toLowerCase();
  if (!isPlatformSlug(slug)) {
    return NextResponse.json({ error: "Unsupported platform" }, { status: 400 });
  }
  const platformSlug = slug as PlatformSlug;

  const job =
    platformSlug === "upwork"
      ? await prisma.upworkJob.findUnique({ where: { id } })
      : platformSlug === "wwr"
        ? await prisma.wwrJob.findUnique({ where: { id } })
        : platformSlug === "remotive"
          ? await prisma.remotiveJob.findUnique({ where: { id } })
          : platformSlug === "remoteok"
            ? await prisma.remoteOkJob.findUnique({ where: { id } })
            : platformSlug === "himalayas"
              ? await prisma.himalayasJob.findUnique({ where: { id } })
            : await prisma.baaeedJob.findUnique({ where: { id } });
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const result = await processJobWithAi(id, platformSlug);

  // A regenerated job crossing its platform threshold for the first time also pings.
  const notify = await maybeNotifyJob(id, platformSlug);
  const updated =
    platformSlug === "upwork"
      ? await prisma.upworkJob.findUnique({ where: { id } })
      : platformSlug === "wwr"
        ? await prisma.wwrJob.findUnique({ where: { id } })
        : platformSlug === "remotive"
          ? await prisma.remotiveJob.findUnique({ where: { id } })
          : platformSlug === "remoteok"
            ? await prisma.remoteOkJob.findUnique({ where: { id } })
            : platformSlug === "himalayas"
              ? await prisma.himalayasJob.findUnique({ where: { id } })
            : await prisma.baaeedJob.findUnique({ where: { id } });

  return NextResponse.json({ result, notify, job: updated });
}
