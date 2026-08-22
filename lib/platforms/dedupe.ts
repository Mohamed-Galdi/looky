// Dedup per platform. Upwork dedupes on the unique external id; Baaeed falls
// back to (title, publishedAt) because its RSS items carry no guid. WWR always
// carries a guid (== link), so it dedupes on that, falling back to
// (titleNormalized, publishedAt) like Baaeed when the guid is missing.

import { prisma } from "@/lib/db/prisma";
import { normalizeTitle } from "@/lib/dedupe/matcher";

/**
 * Returns the existing Upwork job when the external id is already stored
 * (bumping lastSeenAt), or null when it should be inserted.
 */
export async function matchExistingUpworkJob(externalId: string): Promise<{ id: string } | null> {
  const existing = await prisma.upworkJob.findUnique({ where: { externalId } });
  if (!existing) return null;
  await prisma.upworkJob.update({
    where: { id: existing.id },
    data: { lastSeenAt: new Date() },
  });
  return existing;
}

export interface BaaeedItemLike {
  externalId?: string | null;
  title: string;
  company?: string | null;
  publishedAt: Date;
}

/**
 * Returns the existing Baaeed job when the incoming item is a duplicate
 * (bumping lastSeenAt), or null when it should be inserted.
 *
 * 1. if externalId present, match on it (unique)
 * 2. else match on (titleNormalized, publishedAt); same title+time with a
 *    different company is treated as a genuine repost → new job.
 */
export async function matchExistingBaaeedJob(item: BaaeedItemLike): Promise<{ id: string } | null> {
  const titleNormalized = normalizeTitle(item.title);

  if (item.externalId) {
    const existing = await prisma.baaeedJob.findUnique({ where: { externalId: item.externalId } });
    if (existing) {
      await prisma.baaeedJob.update({
        where: { id: existing.id },
        data: { lastSeenAt: new Date() },
      });
      return existing;
    }
  }

  const existing = await prisma.baaeedJob.findFirst({
    where: { titleNormalized, publishedAt: item.publishedAt },
  });
  if (!existing) return null;

  const itemCompany = item.company?.trim().toLowerCase();
  const existingCompany = existing.company?.trim().toLowerCase();
  if (itemCompany && existingCompany && itemCompany !== existingCompany) {
    return null;
  }

  await prisma.baaeedJob.update({
    where: { id: existing.id },
    data: { lastSeenAt: new Date() },
  });
  return existing;
}

export interface WwrItemLike {
  externalId?: string | null;
  title: string;
  company?: string | null;
  publishedAt: Date;
}

/**
 * Returns the existing WWR job when the incoming item is a duplicate (bumping
 * lastSeenAt), or null when it should be inserted.
 *
 * 1. if the feed guid/link (externalId) is present, match on it (unique)
 * 2. else match on (titleNormalized, publishedAt); same title+time with a
 *    different company is treated as a genuine repost → new job.
 */
export async function matchExistingWwrJob(item: WwrItemLike): Promise<{ id: string } | null> {
  const titleNormalized = normalizeTitle(item.title);

  if (item.externalId) {
    const existing = await prisma.wwrJob.findUnique({ where: { externalId: item.externalId } });
    if (existing) {
      await prisma.wwrJob.update({
        where: { id: existing.id },
        data: { lastSeenAt: new Date() },
      });
      return existing;
    }
  }

  const existing = await prisma.wwrJob.findFirst({
    where: { titleNormalized, publishedAt: item.publishedAt },
  });
  if (!existing) return null;

  const itemCompany = item.company?.trim().toLowerCase();
  const existingCompany = existing.company?.trim().toLowerCase();
  if (itemCompany && existingCompany && itemCompany !== existingCompany) {
    return null;
  }

  await prisma.wwrJob.update({
    where: { id: existing.id },
    data: { lastSeenAt: new Date() },
  });
  return existing;
}

export interface RemotiveItemLike {
  externalId: string;
  title: string;
  companyName?: string | null;
  publishedAt: Date;
}

/**
 * Returns the existing Remotive job when the incoming item is a duplicate
 * (bumping lastSeenAt), or null when it should be inserted.
 *
 * 1. match on externalId (unique — Remotive's job id)
 * 2. fallback: match on (titleNormalized, publishedAt); same title+time with a
 *    different company is treated as a genuine repost → new job.
 */
export async function matchExistingRemotiveJob(item: RemotiveItemLike): Promise<{ id: string } | null> {
  const existing = await prisma.remotiveJob.findUnique({ where: { externalId: item.externalId } });
  if (existing) {
    await prisma.remotiveJob.update({
      where: { id: existing.id },
      data: { lastSeenAt: new Date() },
    });
    return existing;
  }

  const titleNormalized = normalizeTitle(item.title);
  const fallback = await prisma.remotiveJob.findFirst({
    where: { titleNormalized, publishedAt: item.publishedAt },
  });
  if (!fallback) return null;

  const itemCompany = item.companyName?.trim().toLowerCase();
  const existingCompany = fallback.companyName?.trim().toLowerCase();
  if (itemCompany && existingCompany && itemCompany !== existingCompany) {
    return null;
  }

  await prisma.remotiveJob.update({
    where: { id: fallback.id },
    data: { lastSeenAt: new Date() },
  });
  return fallback;
}

export interface RemoteOkItemLike {
  externalId: string;
  title: string;
  companyName?: string | null;
  publishedAt: Date;
}

export interface HimalayasItemLike {
  externalId: string;
  title: string;
  companyName?: string | null;
  publishedAt: Date;
}

export interface MostaqlItemLike {
  externalId: string;
  title: string;
  company?: string | null;
  publishedAt: Date;
}

export async function matchExistingMostaqlJob(item: MostaqlItemLike): Promise<{ id: string } | null> {
  const existing = await prisma.mostaqlJob.findUnique({ where: { externalId: item.externalId } });
  if (existing) {
    await prisma.mostaqlJob.update({ where: { id: existing.id }, data: { lastSeenAt: new Date() } });
    return existing;
  }
  const fallback = await prisma.mostaqlJob.findFirst({
    where: { titleNormalized: normalizeTitle(item.title), publishedAt: item.publishedAt },
  });
  if (!fallback) return null;
  const company = item.company?.trim().toLowerCase();
  const existingCompany = fallback.company?.trim().toLowerCase();
  if (company && existingCompany && company !== existingCompany) return null;
  await prisma.mostaqlJob.update({ where: { id: fallback.id }, data: { lastSeenAt: new Date() } });
  return fallback;
}

export async function matchExistingHimalayasJob(item: HimalayasItemLike): Promise<{ id: string } | null> {
  const existing = await prisma.himalayasJob.findUnique({ where: { externalId: item.externalId } });
  if (existing) {
    await prisma.himalayasJob.update({ where: { id: existing.id }, data: { lastSeenAt: new Date() } });
    return existing;
  }
  const fallback = await prisma.himalayasJob.findFirst({
    where: { titleNormalized: normalizeTitle(item.title), publishedAt: item.publishedAt },
  });
  if (!fallback) return null;
  const company = item.companyName?.trim().toLowerCase();
  const existingCompany = fallback.companyName?.trim().toLowerCase();
  if (company && existingCompany && company !== existingCompany) return null;
  await prisma.himalayasJob.update({ where: { id: fallback.id }, data: { lastSeenAt: new Date() } });
  return fallback;
}

/**
 * Returns the existing Remote OK job when the incoming item is a duplicate
 * (bumping lastSeenAt), or null when it should be inserted.
 *
 * 1. match on externalId (unique — Remote OK's job id)
 * 2. fallback: match on (titleNormalized, publishedAt); same title+time with a
 *    different company is treated as a genuine repost → new job.
 */
export async function matchExistingRemoteOkJob(item: RemoteOkItemLike): Promise<{ id: string } | null> {
  const existing = await prisma.remoteOkJob.findUnique({ where: { externalId: item.externalId } });
  if (existing) {
    await prisma.remoteOkJob.update({
      where: { id: existing.id },
      data: { lastSeenAt: new Date() },
    });
    return existing;
  }

  const titleNormalized = normalizeTitle(item.title);
  const fallback = await prisma.remoteOkJob.findFirst({
    where: { titleNormalized, publishedAt: item.publishedAt },
  });
  if (!fallback) return null;

  const itemCompany = item.companyName?.trim().toLowerCase();
  const existingCompany = fallback.companyName?.trim().toLowerCase();
  if (itemCompany && existingCompany && itemCompany !== existingCompany) {
    return null;
  }

  await prisma.remoteOkJob.update({
    where: { id: fallback.id },
    data: { lastSeenAt: new Date() },
  });
  return fallback;
}
