import { prisma } from "@/lib/db/prisma";
import { keywordThresholdFor } from "@/lib/platforms/types";
import {
  ScoringPlatformTabs,
  type ScoringPlatformTabProps,
} from "@/components/settings/scoring-tabs";

export const dynamic = "force-dynamic";

export default async function ScoringSettingsPage() {
  const [rules, settings] = await Promise.all([
    prisma.scoringRule.findMany({
      orderBy: [{ weight: "desc" }, { keyword: "asc" }],
    }),
    prisma.settings.findUnique({ where: { id: 1 } }),
  ]);

  const serialize = (rows: typeof rules) =>
    rows.map((rule) => ({
      id: rule.id,
      keyword: rule.keyword,
      weight: rule.weight,
      enabled: rule.enabled,
    }));

  const props: ScoringPlatformTabProps = {
    upwork: {
      rules: serialize(rules.filter((rule) => rule.platform === "upwork")),
      keywordThreshold: keywordThresholdFor(settings, "upwork"),
    },
    baaeed: {
      rules: serialize(rules.filter((rule) => rule.platform !== "upwork")),
      keywordThreshold: keywordThresholdFor(settings, "baaeed"),
    },
  };

  return <ScoringPlatformTabs {...props} />;
}
