import type { Job } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import type { RssItem } from "@/lib/rss/parser";

// Normalizes a title for dedup: lowercase, trim, collapse internal whitespace,
// strip trailing punctuation. See Architecture spec §5 step 1.
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[\s.,;:!?…]+$/g, "");
}

/**
 * Returns the existing Job when the incoming item is a duplicate (bumping its
 * lastSeenAt), or null when it should be inserted as a new Job.
 *
 * Matches the Algorithm in Architecture spec §5:
 * 1. normalize title
 * 2. if externalId present, match on (feedId, externalId)
 * 3. else match on (feedId, titleNormalized, publishedAt); same title+time
 *    with a different company is treated as a genuine repost → new job.
 */
export async function matchExistingJob(
  feedId: string,
  item: RssItem
): Promise<Job | null> {
  const titleNormalized = normalizeTitle(item.title);

  if (item.externalId) {
    const existing = await prisma.job.findFirst({
      where: { feedId, externalId: item.externalId },
    });
    if (existing) {
      await prisma.job.update({
        where: { id: existing.id },
        data: { lastSeenAt: new Date() },
      });
      return existing;
    }
  }

  const existing = await prisma.job.findFirst({
    where: { feedId, titleNormalized, publishedAt: item.publishedAt },
  });
  if (!existing) return null;

  const itemCompany = item.company?.trim().toLowerCase();
  const existingCompany = existing.company?.trim().toLowerCase();
  if (itemCompany && existingCompany && itemCompany !== existingCompany) {
    // Same title + time but different company — not the same listing.
    return null;
  }

  await prisma.job.update({
    where: { id: existing.id },
    data: { lastSeenAt: new Date() },
  });
  return existing;
}
