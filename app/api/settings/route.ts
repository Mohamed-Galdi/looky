import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import type { Settings } from "@prisma/client";

// GET  /api/settings — Settings + Profile (single rows, id = 1).
// PATCH /api/settings — partial update of Settings. Secrets are never returned;
// the client sees only *_Configured booleans. Empty strings mean "leave as-is"
// for the API key, or "clear to null" for the optional prompts/models.

const settingsPatchSchema = z.object({
  openRouterApiKey: z.string().trim().optional(), // non-empty → set; empty/absent → keep
  aiModel: z.string().trim().min(1).optional(),
  aiFallbackModel: z.string().trim().nullable().optional(), // "" → null
  aiTemperature: z.number().min(0).max(2).optional(),
  aiMaxTokens: z.number().int().min(100).max(8000).optional(),
  systemPrompt: z.string().nullable().optional(), // "" → null (use default template)
  proposalPrompt: z.string().nullable().optional(),
  summaryPrompt: z.string().nullable().optional(),
  upworkKeywordThreshold: z.number().int().min(0).max(1000).optional(),
  baaeedKeywordThreshold: z.number().int().min(0).max(1000).optional(),
  wwrKeywordThreshold: z.number().int().min(0).max(1000).optional(),
  upworkTelegramThreshold: z.number().int().min(0).max(100).optional(),
  baaeedTelegramThreshold: z.number().int().min(0).max(100).optional(),
  wwrTelegramThreshold: z.number().int().min(0).max(100).optional(),
  remotiveKeywordThreshold: z.number().int().min(0).max(1000).optional(),
  remotiveTelegramThreshold: z.number().int().min(0).max(100).optional(),
  remoteokKeywordThreshold: z.number().int().min(0).max(1000).optional(),
  remoteokTelegramThreshold: z.number().int().min(0).max(100).optional(),
  himalayasKeywordThreshold: z.number().int().min(0).max(1000).optional(),
  himalayasTelegramThreshold: z.number().int().min(0).max(100).optional(),
  mostaqlKeywordThreshold: z.number().int().min(0).max(1000).optional(),
  mostaqlTelegramThreshold: z.number().int().min(0).max(100).optional(),
  upworkFilters: z.record(z.string(), z.unknown()).optional(),
  telegramBotToken: z.string().trim().nullable().optional(),
  telegramChatId: z.string().trim().nullable().optional(),
  timezone: z.string().trim().min(1).optional(),
  maxJobsPerCheck: z.number().int().min(1).max(1000).optional(),
  historyRetentionDays: z.number().int().min(1).nullable().optional(),
  darkMode: z.boolean().optional(),
});

type PatchInput = z.infer<typeof settingsPatchSchema>;

function normalizePatch(input: PatchInput): Record<string, unknown> {
  const data: Record<string, unknown> = {};

  if (typeof input.openRouterApiKey === "string" && input.openRouterApiKey.trim()) {
    data.openRouterApiKey = input.openRouterApiKey.trim();
  }
  if (input.aiModel !== undefined) data.aiModel = input.aiModel;
  if (input.aiFallbackModel !== undefined) {
    data.aiFallbackModel = input.aiFallbackModel === "" ? null : input.aiFallbackModel;
  }
  if (input.aiTemperature !== undefined) data.aiTemperature = input.aiTemperature;
  if (input.aiMaxTokens !== undefined) data.aiMaxTokens = input.aiMaxTokens;
  for (const key of ["systemPrompt", "proposalPrompt", "summaryPrompt"] as const) {
    if (input[key] !== undefined) data[key] = input[key] === "" ? null : input[key];
  }
  for (const key of [
    "upworkKeywordThreshold",
    "baaeedKeywordThreshold",
    "wwrKeywordThreshold",
    "remotiveKeywordThreshold",
    "remoteokKeywordThreshold",
    "upworkTelegramThreshold",
    "baaeedTelegramThreshold",
    "wwrTelegramThreshold",
    "remotiveTelegramThreshold",
    "remoteokTelegramThreshold",
    "himalayasKeywordThreshold",
    "himalayasTelegramThreshold",
    "mostaqlKeywordThreshold",
    "mostaqlTelegramThreshold",
  ] as const) {
    if (input[key] !== undefined) data[key] = input[key];
  }
  if (input.upworkFilters !== undefined) data.upworkFilters = input.upworkFilters;
  if (input.telegramBotToken !== undefined) {
    data.telegramBotToken = input.telegramBotToken === "" ? null : input.telegramBotToken;
  }
  if (input.telegramChatId !== undefined) {
    data.telegramChatId = input.telegramChatId === "" ? null : input.telegramChatId;
  }
  if (input.timezone !== undefined) data.timezone = input.timezone;
  if (input.maxJobsPerCheck !== undefined) data.maxJobsPerCheck = input.maxJobsPerCheck;
  if (input.historyRetentionDays !== undefined) data.historyRetentionDays = input.historyRetentionDays;
  if (input.darkMode !== undefined) data.darkMode = input.darkMode;

  return data;
}

function sanitize(settings: Settings | null) {
  if (!settings) return null;
  return {
    id: settings.id,
    aiModel: settings.aiModel,
    aiFallbackModel: settings.aiFallbackModel,
    aiTemperature: settings.aiTemperature,
    aiMaxTokens: settings.aiMaxTokens,
    systemPrompt: settings.systemPrompt,
    proposalPrompt: settings.proposalPrompt,
    summaryPrompt: settings.summaryPrompt,
    upworkKeywordThreshold: settings.upworkKeywordThreshold,
    baaeedKeywordThreshold: settings.baaeedKeywordThreshold,
    wwrKeywordThreshold: settings.wwrKeywordThreshold,
    remotiveKeywordThreshold: settings.remotiveKeywordThreshold,
    remoteokKeywordThreshold: settings.remoteokKeywordThreshold,
    upworkTelegramThreshold: settings.upworkTelegramThreshold,
    baaeedTelegramThreshold: settings.baaeedTelegramThreshold,
    wwrTelegramThreshold: settings.wwrTelegramThreshold,
    remotiveTelegramThreshold: settings.remotiveTelegramThreshold,
    remoteokTelegramThreshold: settings.remoteokTelegramThreshold,
    himalayasKeywordThreshold: settings.himalayasKeywordThreshold,
    himalayasTelegramThreshold: settings.himalayasTelegramThreshold,
    mostaqlKeywordThreshold: settings.mostaqlKeywordThreshold,
    mostaqlTelegramThreshold: settings.mostaqlTelegramThreshold,
    upworkFilters: settings.upworkFilters,
    timezone: settings.timezone,
    maxJobsPerCheck: settings.maxJobsPerCheck,
    historyRetentionDays: settings.historyRetentionDays,
    darkMode: settings.darkMode,
    openRouterApiKeyConfigured: Boolean(
      settings.openRouterApiKey || process.env.OPENROUTER_API_KEY
    ),
    upworkApiConfigured: Boolean(
      process.env.APIFY_API_TOKEN && process.env.VIBEWORKER_API_KEY
    ),
    upworkApiEndpointConfigured: Boolean(process.env.UPWORK_API_ENDPOINT),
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
