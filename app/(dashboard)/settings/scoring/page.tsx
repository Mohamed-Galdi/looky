import { prisma } from "@/lib/db/prisma";
import { ScoringManager, type ScoringRuleRow } from "@/components/settings/scoring-manager";

export const dynamic = "force-dynamic";

export default async function ScoringSettingsPage() {
  const [rules, settings] = await Promise.all([
    prisma.scoringRule.findMany({
      orderBy: [{ keyword: "asc" }, { createdAt: "asc" }],
    }),
    prisma.settings.findUnique({ where: { id: 1 } }),
  ]);

  const serialized: ScoringRuleRow[] = rules.map((rule) => ({
    id: rule.id,
    keyword: rule.keyword,
    weight: rule.weight,
    enabled: rule.enabled,
  }));

  return (
    <ScoringManager rules={serialized} keywordThreshold={settings?.keywordThreshold ?? 30} />
  );
}
