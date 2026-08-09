import { prisma } from "@/lib/db/prisma";
import type { JobStatus, Profile, Settings } from "@prisma/client";
import { callOpenRouter, extractJson } from "./client";
import { aiResponseSchema, type AiResponse } from "./schema";
import {
  buildSystemPrompt,
  buildUserPrompt,
  type PromptJobLike,
} from "./prompts";

// Orchestrates one job through the AI pipeline (Architecture spec §7): build
// prompts from Settings + Profile + recent proposals, call OpenRouter (retrying
// once against the fallback model), persist an AiRun row for EVERY attempt, then
// move the job to READY (or AI_FAILED). Never throws — the cron route relies on
// this to keep processing the rest of the batch.

const DEFAULT_MODEL = "deepseek/deepseek-r1:free";

export interface AiContext {
  settings: Settings | null;
  profile: Profile | null;
  recentProposals: string[];
  apiKey: string | null;
}

export interface ProcessJobWithAiResult {
  ok: boolean;
  status: JobStatus;
  model: string | null;
  error: string | null;
}

export async function loadAiContext(): Promise<AiContext> {
  const [settings, profile] = await Promise.all([
    prisma.settings.findUnique({ where: { id: 1 } }),
    prisma.profile.findUnique({ where: { id: 1 } }),
  ]);

  // AI Memory (spec §7.6): the 5 most recent APPLIED proposals, injected into
  // the system prompt placeholder for a consistent voice.
  const applied = await prisma.job.findMany({
    where: { status: "APPLIED", proposal: { not: null } },
    orderBy: { appliedAt: "desc" },
    take: 5,
    select: { proposal: true },
  });

  return {
    settings,
    profile,
    recentProposals: applied.map((job) => job.proposal!).filter(Boolean),
    apiKey:
      settings?.openRouterApiKey?.trim() ||
      process.env.OPENROUTER_API_KEY?.trim() ||
      null,
  };
}

export interface AttemptResult {
  model: string;
  success: boolean;
  raw: string | null;
  parsed: AiResponse | null;
  error: string | null;
  latencyMs: number;
}

async function attempt(
  model: string,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  temperature: number,
  maxTokens: number
): Promise<AttemptResult> {
  let latencyMs = 0;
  try {
    const result = await callOpenRouter({
      model,
      apiKey,
      systemPrompt,
      userPrompt,
      temperature,
      maxTokens,
    });
    latencyMs = result.latencyMs;
    const parsed = aiResponseSchema.parse(extractJson(result.raw));
    return { model, success: true, raw: result.raw, parsed, error: null, latencyMs };
  } catch (error) {
    return {
      model,
      success: false,
      raw: null,
      parsed: null,
      error: error instanceof Error ? error.message : String(error),
      latencyMs,
    };
  }
}

export interface AiPromptRun {
  ok: boolean;
  model: string | null;
  raw: string | null;
  parsed: AiResponse | null;
  error: string | null;
  attempts: AttemptResult[];
}

// Runs the primary model then, on failure, the fallback. Shared by the cron
// pipeline and /api/settings/test-prompt so both behave identically.
export async function runPrompt(
  ctx: Pick<AiContext, "settings" | "apiKey">,
  systemPrompt: string,
  userPrompt: string
): Promise<AiPromptRun> {
  const temperature = ctx.settings?.aiTemperature ?? 0.6;
  const maxTokens = ctx.settings?.aiMaxTokens ?? 1500;
  const primaryModel = ctx.settings?.aiModel || DEFAULT_MODEL;
  const fallbackModel = ctx.settings?.aiFallbackModel;

  if (!ctx.apiKey) {
    return {
      ok: false,
      model: null,
      raw: null,
      parsed: null,
      error: "No OpenRouter API key configured",
      attempts: [
        {
          model: primaryModel,
          success: false,
          raw: null,
          parsed: null,
          error: "No OpenRouter API key configured",
          latencyMs: 0,
        },
      ],
    };
  }

  const attempts: AttemptResult[] = [];
  let result = await attempt(primaryModel, ctx.apiKey, systemPrompt, userPrompt, temperature, maxTokens);
  attempts.push(result);

  if (!result.success && fallbackModel) {
    const fallback = await attempt(fallbackModel, ctx.apiKey, systemPrompt, userPrompt, temperature, maxTokens);
    attempts.push(fallback);
    result = fallback;
  }

  const error = result.success
    ? null
    : attempts.map((a) => a.error).filter(Boolean).join(" → fallback: ") || "AI call failed";

  return {
    ok: result.success,
    model: result.model,
    raw: result.raw,
    parsed: result.parsed,
    error,
    attempts,
  };
}

async function recordAiRun(params: {
  jobId: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  success: boolean;
  raw?: string | null;
  parsed?: AiResponse | null;
  error?: string | null;
  latencyMs?: number;
}) {
  await prisma.aiRun.create({
    data: {
      jobId: params.jobId,
      model: params.model,
      promptSystem: params.systemPrompt,
      promptUser: params.userPrompt,
      rawResponse: params.raw ?? null,
      parsedSummary: params.parsed?.summary ?? null,
      parsedProposal: params.parsed?.proposal ?? null,
      parsedReasoning: params.parsed?.reasoning ?? null,
      parsedScore: params.parsed?.ai_score ?? null,
      success: params.success,
      errorMessage: params.error ?? null,
      latencyMs: params.latencyMs ?? null,
    },
  });
}

export async function processJobWithAi(jobId: string): Promise<ProcessJobWithAiResult> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { feed: { select: { promptOverride: true } } },
  });

  if (!job) {
    return { ok: false, status: "AI_FAILED", model: null, error: "Job not found" };
  }

  const ctx = await loadAiContext();
  const promptJob: PromptJobLike = {
    title: job.title,
    platform: job.platform,
    company: job.company,
    description: job.description,
    keywordScore: job.keywordScore,
  };
  const systemPrompt = buildSystemPrompt({
    settings: ctx.settings,
    profile: ctx.profile,
    feedPromptOverride: job.feed?.promptOverride,
    recentProposals: ctx.recentProposals,
  });
  const userPrompt = buildUserPrompt(promptJob);

  const { ok, model, parsed, error, attempts } = await runPrompt(ctx, systemPrompt, userPrompt);

  // Persist one AiRun row per attempt — the full audit trail (spec §7.5).
  for (const a of attempts) {
    await recordAiRun({
      jobId,
      model: a.model,
      systemPrompt,
      userPrompt,
      success: a.success,
      raw: a.raw,
      parsed: a.parsed,
      error: a.error,
      latencyMs: a.latencyMs,
    });
  }

  if (ok && parsed) {
    // Keep APPLIED/ARCHIVED as-is on a regenerate; everything else → READY.
    const nextStatus: JobStatus =
      job.status === "APPLIED" || job.status === "ARCHIVED" ? job.status : "READY";
    await prisma.job.update({
      where: { id: jobId },
      data: {
        status: nextStatus,
        aiScore: parsed.ai_score,
        summary: parsed.summary,
        reasoning: parsed.reasoning,
        proposal: parsed.proposal,
      },
    });
    return { ok: true, status: nextStatus, model, error: null };
  }

  await prisma.job.update({
    where: { id: jobId },
    data: { status: "AI_FAILED" },
  });
  return { ok: false, status: "AI_FAILED", model, error };
}
