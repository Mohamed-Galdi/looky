import { NextResponse } from "next/server";
import { resolveTelegramConfig, sendTelegramMessage } from "@/lib/telegram/client";
import { formatTestMessage } from "@/lib/telegram/formatter";

export const dynamic = "force-dynamic";

// POST /api/telegram/test — sends a test notification with the current bot
// token/chat ID (spec §8). No DB writes.
export async function POST() {
  const config = await resolveTelegramConfig();
  if (!config) {
    return NextResponse.json(
      {
        error:
          "Telegram is not configured. Set the bot token and chat ID in Settings → Telegram, or the TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID env vars.",
      },
      { status: 400 }
    );
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "http://localhost:3000";

  try {
    await sendTelegramMessage(formatTestMessage(appUrl), config);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Failed to send test notification",
      },
      { status: 500 }
    );
  }
}
