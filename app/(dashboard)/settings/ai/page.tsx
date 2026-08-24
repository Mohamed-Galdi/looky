import { prisma } from "@/lib/db/prisma";
import { AiSettingsForm } from "@/components/settings/ai-settings-form";
import { ProposalModelsManager } from "@/components/settings/proposal-models-manager";

export const dynamic = "force-dynamic";

export default async function AiSettingsPage() {
  const [settings, models] = await Promise.all([
    prisma.settings.findUnique({ where: { id: 1 } }),
    prisma.proposalModel.findMany({ orderBy: { createdAt: "asc" } }),
  ]);

  const initial = {
    aiTemperature: settings?.aiTemperature ?? 0.6,
    aiMaxTokens: settings?.aiMaxTokens ?? 1500,
    systemPrompt: settings?.systemPrompt ?? "",
    proposalPrompt: settings?.proposalPrompt ?? "",
    openRouterApiKeyConfigured: Boolean(
      settings?.openRouterApiKey || process.env.OPENROUTER_API_KEY
    ),
  };

  return (
    <div className="flex flex-col gap-6">
      <AiSettingsForm initial={initial} />
      <ProposalModelsManager
        initial={models.map((m) => ({ id: m.id, model: m.model, enabled: m.enabled }))}
      />
    </div>
  );
}
