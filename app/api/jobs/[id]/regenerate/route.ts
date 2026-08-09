import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { processJobWithAi } from "@/lib/ai/pipeline";
import { maybeNotifyJob } from "@/lib/telegram/notify";

export const dynamic = "force-dynamic";

// Re-runs the AI pipeline for one job (spec §8). Creates a new AiRun row and
// updates the Job's pointer fields — the previous AiRun stays for the audit trail.
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const job = await prisma.job.findUnique({ where: { id } });
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const result = await processJobWithAi(id);

  // A regenerated job crossing telegramThreshold for the first time also pings.
  const notify = await maybeNotifyJob(id);
  const updated = await prisma.job.findUnique({
    where: { id },
    include: {
      aiRuns: { orderBy: { createdAt: "desc" }, take: 5 },
      feed: { select: { name: true, platform: true } },
    },
  });

  return NextResponse.json({ result, notify, job: updated });
}
