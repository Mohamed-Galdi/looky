import { prisma } from "@/lib/db/prisma";
import { ScoringManager } from "@/components/settings/scoring-manager";

export const dynamic = "force-dynamic";

export default async function ScoringSettingsPage() {
  const rules = await prisma.scoringRule.findMany({
    orderBy: [{ weight: "desc" }, { keyword: "asc" }],
  });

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
    </div>
  );
}
