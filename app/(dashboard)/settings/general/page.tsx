import { prisma } from "@/lib/db/prisma";
import {
  GeneralSettingsForm,
  type GeneralSettingsData,
} from "@/components/settings/general-settings-form";

export const dynamic = "force-dynamic";

export default async function GeneralSettingsPage() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });

  const initial: GeneralSettingsData = {
    timezone: settings?.timezone ?? "Africa/Casablanca",
    maxJobsPerCheck: settings?.maxJobsPerCheck ?? 10,
    historyRetentionDays: settings?.historyRetentionDays ?? null,
    darkMode: settings?.darkMode ?? false,
  };

  return <GeneralSettingsForm initial={initial} />;
}
