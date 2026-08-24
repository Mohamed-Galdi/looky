import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import type { Settings } from "@prisma/client";

// GET  /api/settings — Settings + Profile (single rows, id = 1).
// PATCH /api/settings — partial update of Settings. Secrets are never returned;
// the client sees only *_Configured booleans. Empty strings mean "leave as-is"
// for the API key, or "clear to null" for the optional prompts.

const settingsPatchSchema = z.object({
  openRouterApiKey: z.string().trim().optional(), // non-empty → set; empty/absent → keep
  aiTemperature: z.number().min(0).max(2).optional(),
  aiMaxTokens: z.number().int().min(100).max(8000).optional(),
  systemPrompt: z.string().nullable().optional(), // "" → null (use default template)
  proposalPrompt: z.string().nullable().optional(),
  baaeedThreshold: z.number().int().min(0).max(1000).optional(),
  wwrThreshold: z.number().int().min(0).max(1000).optional(),
  remotiveThreshold: z.number().int().min(0).max(1000).optional(),
  remoteokThreshold: z.number().int().min(0).max(1000).optional(),
  himalayasThreshold: z.number().int().min(0).max(1000).optional(),
  mostaqlThreshold: z.number().int().min(0).max(1000).optional(),
  telegramBotToken: z.string().trim().nullable().optional(),
  telegramChatId: z.string().trim().nullable().optional(),
  timezone: z.string().trim().min(1).optional(),
  historyRetentionDays: z.number().int().min(1).nullable().optional(),
  darkMode: z.boolean().optional(),
});

type PatchInput = z.infer<typeof settingsPatchSchema>;

function normalizePatch(input: PatchInput): Record<string, unknown> {
  const data: Record<string, unknown> = {};

  if (typeof input.openRouterApiKey === "string" && input.openRouterApiKey.trim()) {
    data.openRouterApiKey = input.openRouterApiKey.trim();
  }
  if (input.aiTemperature !== undefined) data.aiTemperature = input.aiTemperature;
  if (input.aiMaxTokens !== undefined) data.aiMaxTokens = input.aiMaxTokens;
  for (const key of ["systemPrompt", "proposalPrompt"] as const) {
    if (input[key] !== undefined) data[key] = input[key] === "" ? null : input[key];
  }
  for (const key of [
    "baaeedThreshold",
    "wwrThreshold",
    "remotiveThreshold",
    "remoteokThreshold",
    "himalayasThreshold",
    "mostaqlThreshold",
  ] as const) {
    if (input[key] !== undefined) data[key] = input[key];
  }
  if (input.telegramBotToken !== undefined) {
    data.telegramBotToken = input.telegramBotToken === "" ? null : input.telegramBotToken;
  }
  if (input.telegramChatId !== undefined) {
    data.telegramChatId = input.telegramChatId === "" ? null : input.telegramChatId;
  }
  if (input.timezone !== undefined) data.timezone = input.timezone;
  if (input.historyRetentionDays !== undefined) data.historyRetentionDays = input.historyRetentionDays;
  if (input.darkMode !== undefined) data.darkMode = input.darkMode;

  return data;
}

function sanitize(settings: Settings | null) {
  if (!settings) return null;
  return {
    id: settings.id,
    aiTemperature: settings.aiTemperature,
    aiMaxTokens: settings.aiMaxTokens,
    systemPrompt: settings.systemPrompt,
    proposalPrompt: settings.proposalPrompt,
    baaeedThreshold: settings.baaeedThreshold,
    wwrThreshold: settings.wwrThreshold,
    remotiveThreshold: settings.remotiveThreshold,
    remoteokThreshold: settings.remoteokThreshold,
    himalayasThreshold: settings.himalayasThreshold,
    mostaqlThreshold: settings.mostaqlThreshold,
    timezone: settings.timezone,
    historyRetentionDays: settings.historyRetentionDays,
    darkMode: settings.darkMode,
    openRouterApiKeyConfigured: Boolean(
      settings.openRouterApiKey || process.env.OPENROUTER_API_KEY
    ),
    telegramBotTokenConfigured: Boolean(
      settings.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN
    ),
    telegramChatIdConfigured: Boolean(
      settings.telegramChatId || process.env.TELEGRAM_CHAT_ID
    ),
    updatedAt: settings.updatedAt,
  };
}

export async function GET() {
  const [settings, profile] = await Promise.all([
    prisma.settings.findUnique({ where: { id: 1 } }),
    prisma.profile.findUnique({ where: { id: 1 } }),
  ]);

  return NextResponse.json({ settings: sanitize(settings), profile });
}

export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = settingsPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 }
    );
  }

  const data = normalizePatch(parsed.data);
  const settings = await prisma.settings.upsert({
    where: { id: 1 },
    update: data,
    create: { id: 1, ...data },
  });

  return NextResponse.json({ settings: sanitize(settings) });
}
