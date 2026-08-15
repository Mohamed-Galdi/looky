import { prisma } from "@/lib/db/prisma";
import { PlatformsManager } from "@/components/settings/platforms-manager";

export const dynamic = "force-dynamic";

export default async function PlatformsSettingsPage() {
  const feeds = await prisma.feed.findMany({
    orderBy: { name: "asc" },
  });

  const serialized = feeds.map((feed) => ({
    ...feed,
    lastCheckedAt: feed.lastCheckedAt?.toISOString() ?? null,
    createdAt: feed.createdAt.toISOString(),
  }));

  return <PlatformsManager feeds={serialized} />;
}
