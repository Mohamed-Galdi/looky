import { prisma } from "@/lib/db/prisma";
import { parseUpworkFilters } from "@/lib/platforms/types";
import { ScoringManager } from "@/components/settings/scoring-manager";
import { UpworkFiltersForm } from "@/components/settings/upwork-filters-form";

export const dynamic = "force-dynamic";

export default async function ScoringSettingsPage() {
  const [rules, settings] = await Promise.all([
    prisma.scoringRule.findMany({
      orderBy: [{ weight: "desc" }, { keyword: "asc" }],
    }),
    prisma.settings.findUnique({ where: { id: 1 } }),
  ]);

  const serializedRules = rules.map((rule) => ({
    id: rule.id,
    keyword: rule.keyword,
    weight: rule.weight,
    enabled: rule.enabled,
  }));

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <ScoringManager rules={serializedRules} />
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Upwork filters</h2>
          <p className="text-sm text-muted-foreground">
            Eligibility gates for Upwork listings. Thresholds live in the{" "}
            <span className="font-medium text-foreground">Thresholds</span> tab.
          </p>
        </div>
        <UpworkFiltersForm initial={parseUpworkFilters(settings?.upworkFilters)} />
      </section>
    </div>
  );
}
