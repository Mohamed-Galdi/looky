import { prisma } from "@/lib/db/prisma";
import {
  ThresholdsForm,
  type ThresholdsData,
} from "@/components/settings/thresholds-form";

export const dynamic = "force-dynamic";

export default async function ThresholdsSettingsPage() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });

  const initial: ThresholdsData = {
    upworkKeywordThreshold: settings?.upworkKeywordThreshold ?? 30,
    upworkTelegramThreshold: settings?.upworkTelegramThreshold ?? 70,
    baaeedKeywordThreshold: settings?.baaeedKeywordThreshold ?? 30,
    baaeedTelegramThreshold: settings?.baaeedTelegramThreshold ?? 70,
    wwrKeywordThreshold: settings?.wwrKeywordThreshold ?? 30,
    wwrTelegramThreshold: settings?.wwrTelegramThreshold ?? 70,
    remotiveKeywordThreshold: settings?.remotiveKeywordThreshold ?? 30,
    remotiveTelegramThreshold: settings?.remotiveTelegramThreshold ?? 70,
    remoteokKeywordThreshold: settings?.remoteokKeywordThreshold ?? 30,
  remoteokTelegramThreshold: settings?.remoteokTelegramThreshold ?? 70,
    himalayasKeywordThreshold: settings?.himalayasKeywordThreshold ?? 30,
    himalayasTelegramThreshold: settings?.himalayasTelegramThreshold ?? 70,
    mostaqlKeywordThreshold: settings?.mostaqlKeywordThreshold ?? 30,
    mostaqlTelegramThreshold: settings?.mostaqlTelegramThreshold ?? 70,
  };

  return <ThresholdsForm initial={initial} />;
}
