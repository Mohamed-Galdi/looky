import { prisma } from "@/lib/db/prisma";
import { AiSettingsForm } from "@/components/settings/ai-settings-form";

export const dynamic = "force-dynamic";

export default async function AiSettingsPage() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });

  const initial = {
    aiModel: settings?.aiModel ?? "deepseek/deepseek-r1:free",
    aiFallbackModel: settings?.aiFallbackModel ?? "",
    aiTemperature: settings?.aiTemperature ?? 0.6,
    aiMaxTokens: settings?.aiMaxTokens ?? 1500,
    systemPrompt: settings?.systemPrompt ?? "",
    proposalPrompt: settings?.proposalPrompt ?? "",
    summaryPrompt: settings?.summaryPrompt ?? "",
    keywordThreshold: settings?.keywordThreshold ?? 30,
    openRouterApiKeyConfigured: Boolean(
      settings?.openRouterApiKey || process.env.OPENROUTER_API_KEY
    ),
  };

  return <AiSettingsForm initial={initial} />;
}
