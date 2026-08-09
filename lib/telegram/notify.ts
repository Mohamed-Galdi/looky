import { prisma } from "@/lib/db/prisma";
import { resolveTelegramConfig, sendTelegramMessage } from "./client";
import { formatJobNotification } from "./formatter";

// Fires the Telegram notification for a job the first time its AI score meets
// the threshold (Architecture spec §10). Guarded by the `notified` flag so a
// check never double-sends. If sending fails, `notified` is reverted so the
// next check retries — the job is never silently dropped.
//
// Returns { sent, error } where `sent` is true only when a message was
// actually dispatched. `skipped` is true when the job wasn't eligible (no
// score, already notified, below threshold, or no credentials configured).

export interface NotifyResult {
  sent: boolean;
  skipped: boolean;
  error: string | null;
}

export async function maybeNotifyJob(jobId: string): Promise<NotifyResult> {
  const [job, settings] = await Promise.all([
    prisma.job.findUnique({ where: { id: jobId } }),
    prisma.settings.findUnique({ where: { id: 1 } }),
  ]);

  if (!job || job.aiScore === null || job.notified) {
    return { sent: false, skipped: true, error: null };
  }

  const threshold = settings?.telegramThreshold ?? 70;
  if (job.aiScore < threshold) {
    return { sent: false, skipped: true, error: null };
  }

  const config = await resolveTelegramConfig();
  if (!config) {
    // Not configured — don't mark as notified so it fires once credentials
    // are added, but don't treat this as an error either.
    return { sent: false, skipped: true, error: null };
  }

  // Atomically claim the notification so a concurrent check can't double-send.
  const claim = await prisma.job.updateMany({
    where: { id: jobId, notified: false },
    data: { notified: true },
  });
  if (claim.count === 0) {
    return { sent: false, skipped: true, error: null };
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "http://localhost:3000";

  try {
    await sendTelegramMessage(
      formatJobNotification(
        {
          id: job.id,
          title: job.title,
          company: job.company,
          url: job.url,
          aiScore: job.aiScore,
          summary: job.summary,
        },
        appUrl
      ),
      config
    );
    return { sent: true, skipped: false, error: null };
  } catch (error) {
    // Send failed — release the claim so a later check retries.
    await prisma.job.updateMany({
      where: { id: jobId, notified: true },
      data: { notified: false },
    });
    return {
      sent: false,
      skipped: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
