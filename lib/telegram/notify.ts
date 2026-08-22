import { prisma } from "@/lib/db/prisma";
import type { PlatformSlug } from "@/lib/platforms/types";
import { telegramThresholdFor } from "@/lib/platforms/types";
import { resolveTelegramConfig, sendTelegramMessage } from "./client";
import { formatJobNotification } from "./formatter";

// Fires the Telegram notification for a job the first time its AI score meets
// the platform's threshold (Architecture spec §10). Guarded by the `notified`
// flag so a check never double-sends. If sending fails, `notified` is reverted
// so the next check retries — the job is never silently dropped.
//
// Returns { sent, error } where `sent` is true only when a message was
// actually dispatched. `skipped` is true when the job wasn't eligible (no
// score, already notified, below threshold, or no credentials configured).

export interface NotifyResult {
  sent: boolean;
  skipped: boolean;
  error: string | null;
}

export async function maybeNotifyJob(
  jobId: string,
  platform: PlatformSlug
): Promise<NotifyResult> {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const threshold = telegramThresholdFor(settings, platform);

  const found =
    platform === "upwork"
      ? await prisma.upworkJob.findUnique({ where: { id: jobId } })
      : platform === "wwr"
        ? await prisma.wwrJob.findUnique({ where: { id: jobId } })
        : platform === "remotive"
          ? await prisma.remotiveJob.findUnique({ where: { id: jobId } })
          : platform === "remoteok"
            ? await prisma.remoteOkJob.findUnique({ where: { id: jobId } })
            : platform === "himalayas"
              ? await prisma.himalayasJob.findUnique({ where: { id: jobId } })
              : platform === "mostaql"
                ? await prisma.mostaqlJob.findUnique({ where: { id: jobId } })
                : await prisma.baaeedJob.findUnique({ where: { id: jobId } });

  if (!found || found.aiScore === null || found.notified) {
    return { sent: false, skipped: true, error: null };
  }

  if (found.aiScore < threshold) {
    return { sent: false, skipped: true, error: null };
  }

  const config = await resolveTelegramConfig();
  if (!config) {
    // Not configured — don't mark as notified so it fires once credentials
    // are added, but don't treat this as an error either.
    return { sent: false, skipped: true, error: null };
  }

  // Atomically claim the notification so a concurrent check can't double-send.
  const claim =
    platform === "upwork"
      ? await prisma.upworkJob.updateMany({
          where: { id: jobId, notified: false },
          data: { notified: true },
        })
      : platform === "wwr"
        ? await prisma.wwrJob.updateMany({
            where: { id: jobId, notified: false },
            data: { notified: true },
          })
        : platform === "remotive"
          ? await prisma.remotiveJob.updateMany({
              where: { id: jobId, notified: false },
              data: { notified: true },
            })
            : platform === "remoteok"
              ? await prisma.remoteOkJob.updateMany({
                where: { id: jobId, notified: false },
                data: { notified: true },
              })
              : platform === "himalayas"
                ? await prisma.himalayasJob.updateMany({ where: { id: jobId, notified: false }, data: { notified: true } })
                : platform === "mostaql"
                  ? await prisma.mostaqlJob.updateMany({ where: { id: jobId, notified: false }, data: { notified: true } })
                  : await prisma.baaeedJob.updateMany({
                where: { id: jobId, notified: false },
                data: { notified: true },
              });
  if (claim.count === 0) {
    return { sent: false, skipped: true, error: null };
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "http://localhost:3000";

  const isUpwork = "upworkUrl" in found;
  const postedAt = isUpwork ? found.postedAt : found.publishedAt;
  const detectedAt = isUpwork
    ? (found.receivedAt ?? found.firstSeenAt)
    : found.firstSeenAt;
  const company = "companyName" in found ? found.companyName : isUpwork ? null : found.company;

  try {
    await sendTelegramMessage(
      formatJobNotification(
        {
          id: found.id,
          title: found.title,
          company,
          url: isUpwork ? found.upworkUrl : found.url,
          aiScore: found.aiScore,
          summary: found.summary,
          postedAt,
          detectedAt,
        },
        appUrl,
        platform,
        settings?.timezone ?? "UTC"
      ),
      config
    );
    return { sent: true, skipped: false, error: null };
  } catch (error) {
    // Send failed — release the claim so a later check retries.
    if (platform === "upwork") {
      await prisma.upworkJob.updateMany({
        where: { id: jobId, notified: true },
        data: { notified: false },
      });
    } else if (platform === "wwr") {
      await prisma.wwrJob.updateMany({
        where: { id: jobId, notified: true },
        data: { notified: false },
      });
    } else if (platform === "remotive") {
      await prisma.remotiveJob.updateMany({
        where: { id: jobId, notified: true },
        data: { notified: false },
      });
    } else if (platform === "remoteok") {
      await prisma.remoteOkJob.updateMany({
        where: { id: jobId, notified: true },
        data: { notified: false },
      });
    } else if (platform === "himalayas") {
      await prisma.himalayasJob.updateMany({ where: { id: jobId, notified: true }, data: { notified: false } });
    } else if (platform === "mostaql") {
      await prisma.mostaqlJob.updateMany({ where: { id: jobId, notified: true }, data: { notified: false } });
    } else {
      await prisma.baaeedJob.updateMany({
        where: { id: jobId, notified: true },
        data: { notified: false },
      });
    }
    return {
      sent: false,
      skipped: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
