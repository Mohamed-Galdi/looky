import { prisma } from "@/lib/db/prisma";
import {
  ThresholdsForm,
  type ThresholdsData,
} from "@/components/settings/thresholds-form";

export const dynamic = "force-dynamic";

export default async function ThresholdsSettingsPage() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });

  const initial: ThresholdsData = {
    baaeedThreshold: settings?.baaeedThreshold ?? 30,
    wwrThreshold: settings?.wwrThreshold ?? 30,
    remotiveThreshold: settings?.remotiveThreshold ?? 30,
    remoteokThreshold: settings?.remoteokThreshold ?? 30,
    himalayasThreshold: settings?.himalayasThreshold ?? 30,
    mostaqlThreshold: settings?.mostaqlThreshold ?? 30,
  };

  return <ThresholdsForm initial={initial} />;
}
