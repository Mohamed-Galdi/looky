import { prisma } from "@/lib/db/prisma";
import { parseBaaeedFilters, parseUpworkFilters } from "@/lib/platforms/types";
import { FiltersTabs } from "@/components/settings/filters-tabs";

export const dynamic = "force-dynamic";

export default async function FiltersSettingsPage() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });

  const upwork = parseUpworkFilters(settings?.upworkFilters);
  const baaeed = parseBaaeedFilters(settings?.baaeedFilters);

  return <FiltersTabs upwork={upwork} baaeed={baaeed} />;
}
