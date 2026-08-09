import { prisma } from "@/lib/db/prisma";

// Telegram Bot API client. Credentials can come from the Settings row (takes
// precedence, per Architecture spec §13) or the TELEGRAM_BOT_TOKEN /
// TELEGRAM_CHAT_ID env vars as a bootstrap fallback.

export interface TelegramConfig {
  botToken: string;
  chatId: string;
}

// Resolve the effective bot token + chat id. Returns null when not configured.
export async function resolveTelegramConfig(): Promise<TelegramConfig | null> {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });

  const botToken =
    settings?.telegramBotToken?.trim() || process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
  const chatId =
    settings?.telegramChatId?.trim() || process.env.TELEGRAM_CHAT_ID?.trim() || "";

  if (!botToken || !chatId) return null;
  return { botToken, chatId };
}

// Send a message with parse_mode: MarkdownV2. Throws on non-OK responses so
// callers can surface a precise error (bad token, chat not found, etc.).
export async function sendTelegramMessage(
  text: string,
  config: TelegramConfig
): Promise<void> {
  const res = await fetch(`https://api.telegram.org/bot${config.botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: config.chatId,
      text,
      parse_mode: "MarkdownV2",
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Telegram API error ${res.status}: ${body}`);
  }
}
