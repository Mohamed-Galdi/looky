import { prisma } from "@/lib/db/prisma";
import { TelegramSettingsForm } from "@/components/settings/telegram-settings-form";

export const dynamic = "force-dynamic";

export default async function TelegramSettingsPage() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });

  const initial = {
    telegramBotTokenConfigured: Boolean(
      settings?.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN
    ),
    telegramChatIdConfigured: Boolean(
      settings?.telegramChatId || process.env.TELEGRAM_CHAT_ID
    ),
    upworkTelegramThreshold: settings?.upworkTelegramThreshold ?? 70,
    baaeedTelegramThreshold: settings?.baaeedTelegramThreshold ?? 70,
  };

  return <TelegramSettingsForm initial={initial} />;
}
