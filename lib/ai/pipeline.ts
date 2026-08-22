import { prisma } from "@/lib/db/prisma";
import type { JobStatus, Prisma, Profile, Settings } from "@prisma/client";
import type { PlatformSlug } from "@/lib/platforms/types";
import { findJob, updateJob } from "@/lib/jobs";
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
//
// Jobs live in two platform tables, so every function takes a PlatformSlug and
// dispatches through it.

const DEFAULT_MODEL = "openai/gpt-oss-20b:free";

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

  // AI Memory (spec §7.6): the 5 most recent APPLIED proposals across every
  // platform, injected into the system prompt placeholder for a consistent voice.
  const [upworkApplied, baaeedApplied, wwrApplied, remotiveApplied, remoteokApplied, himalayasApplied, mostaqlApplied] = await Promise.all([
    prisma.upworkJob.findMany({
      where: { status: "APPLIED", proposal: { not: null } },
      orderBy: { appliedAt: "desc" },
      take: 5,
      select: { proposal: true, appliedAt: true },
    }),
    prisma.baaeedJob.findMany({
      where: { status: "APPLIED", proposal: { not: null } },
      orderBy: { appliedAt: "desc" },
      take: 5,
      select: { proposal: true, appliedAt: true },
    }),
    prisma.wwrJob.findMany({
      where: { status: "APPLIED", proposal: { not: null } },
      orderBy: { appliedAt: "desc" },
      take: 5,
      select: { proposal: true, appliedAt: true },
    }),
    prisma.remotiveJob.findMany({
      where: { status: "APPLIED", proposal: { not: null } },
      orderBy: { appliedAt: "desc" },
      take: 5,
      select: { proposal: true, appliedAt: true },
    }),
    prisma.remoteOkJob.findMany({
      where: { status: "APPLIED", proposal: { not: null } },
      orderBy: { appliedAt: "desc" },
      take: 5,
      select: { proposal: true, appliedAt: true },
    }),
    prisma.himalayasJob.findMany({ where: { status: "APPLIED", proposal: { not: null } }, orderBy: { appliedAt: "desc" }, take: 5, select: { proposal: true, appliedAt: true } }),
    prisma.mostaqlJob.findMany({ where: { status: "APPLIED", proposal: { not: null } }, orderBy: { appliedAt: "desc" }, take: 5, select: { proposal: true, appliedAt: true } }),
  ]);

  const recentProposals = [
    ...upworkApplied,
    ...baaeedApplied,
    ...wwrApplied,
    ...remotiveApplied,
    ...remoteokApplied,
    ...himalayasApplied,
    ...mostaqlApplied,
  ]
    .filter((job) => job.proposal && job.appliedAt)
    .sort((a, b) => (b.appliedAt!.getTime() - a.appliedAt!.getTime()))
    .slice(0, 5)
    .map((job) => job.proposal!);

  return {
    settings,
    profile,
    recentProposals,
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
  platform: PlatformSlug;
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
      platform: params.platform,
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

// Upwork-specific prompt enrichment: budget, type, skills and client signals
// plus the Vibeworker scores are appended so the AI can score with full context.
// These are additional signals — Looky still computes its own final score.
interface UpworkPromptContext {
  category: string | null;
  jobType: string | null;
  budget: number | null;
  budgetMax: number | null;
  experienceLevel: string | null;
  duration: string | null;
  connects: number | null;
  hoursPerWeek: string | null;
  skills: unknown;
  clientLocation: string | null;
  clientPaymentVerified: boolean | null;
  clientTotalSpent: string | null;
  clientHireRate: string | null;
  clientRating: number | null;
  clientAvgRate: number | null;
  scores: unknown;
  postedAt: Date | null;
}

function formatUpworkContext(job: UpworkPromptContext): string {
  const parts: string[] = [];
  if (job.category) parts.push(`Category: ${job.category}`);
  if (job.jobType) parts.push(`Job type: ${job.jobType}`);
  if (job.budget !== null || job.budgetMax !== null) {
    parts.push(`Budget: ${job.budgetMax ?? job.budget}${job.budgetMax !== null && job.budget !== null ? ` (range ${job.budget}–${job.budgetMax})` : ""}`);
  }
  if (job.experienceLevel) parts.push(`Experience level: ${job.experienceLevel}`);
  if (job.duration) parts.push(`Duration: ${job.duration}`);
  if (job.hoursPerWeek) parts.push(`Hours per week: ${job.hoursPerWeek}`);
  if (job.connects !== null) parts.push(`Connects: ${job.connects}`);
  if (Array.isArray(job.skills) && job.skills.length > 0) parts.push(`Skills: ${job.skills.join(", ")}`);
  if (job.clientLocation) parts.push(`Client location: ${job.clientLocation}`);
  if (typeof job.clientRating === "number") parts.push(`Client rating: ${job.clientRating}`);
  if (typeof job.clientAvgRate === "number") parts.push(`Client avg rate: ${job.clientAvgRate}`);
  if (job.clientTotalSpent) parts.push(`Client total spent: ${job.clientTotalSpent}`);
  if (job.clientHireRate) parts.push(`Client hire rate: ${job.clientHireRate}`);
  if (job.clientPaymentVerified !== null) parts.push(`Client payment verified: ${job.clientPaymentVerified}`);
  if (job.scores && typeof job.scores === "object") {
    parts.push(`External scores: ${JSON.stringify(job.scores)}`);
  }
  return parts.length ? parts.join("\n") : "";
}

// WWR-specific prompt enrichment: region, country, state, category, type and
// skills are appended so the AI can score with full context — same philosophy
// as the Upwork context block. `expiresAt` tells the AI how long the listing
// stays open.
interface WwrPromptContext {
  company: string | null;
  region: string | null;
  country: string | null;
  state: string | null;
  skills: unknown;
  category: string | null;
  type: string | null;
  expiresAt: Date | null;
}

function formatWwrContext(job: WwrPromptContext): string {
  const parts: string[] = [];
  if (job.company) parts.push(`Company: ${job.company}`);
  if (job.region) parts.push(`Region: ${job.region}`);
  if (job.country) parts.push(`Country: ${job.country}`);
  if (job.state) parts.push(`State: ${job.state}`);
  if (job.category) parts.push(`Category: ${job.category}`);
  if (job.type) parts.push(`Type: ${job.type}`);
  if (Array.isArray(job.skills) && job.skills.length > 0) parts.push(`Skills: ${job.skills.join(", ")}`);
  if (job.expiresAt) parts.push(`Listing expires: ${job.expiresAt.toISOString()}`);
  return parts.length ? parts.join("\n") : "";
}

// Remotive-specific prompt enrichment: company, category, job type, salary and
// location restriction give the AI full context for scoring.
interface RemotivePromptContext {
  companyName: string | null;
  category: string | null;
  jobType: string | null;
  salary: string | null;
  candidateRequiredLocation: string | null;
}

interface HimalayasPromptContext {
  companyName: string | null; employmentType: string | null; locationRestrictions: unknown;
  timezoneRestriction: unknown; category: unknown; minSalary: number | null; maxSalary: number | null;
  salaryPeriod: string | null; currency: string | null; expiresAt: Date | null;
}

interface MostaqlPromptContext {
  company: string | null; budgetMin: number | null; budgetMax: number | null;
  deliveryDays: number | null; skills: unknown; category: string | null; bidCount: number | null;
}

function formatMostaqlContext(job: MostaqlPromptContext): string {
  const parts: string[] = [];
  if (job.company) parts.push(`Project owner: ${job.company}`);
  if (job.category) parts.push(`Category: ${job.category}`);
  if (Array.isArray(job.skills) && job.skills.length) parts.push(`Skills: ${job.skills.join(", ")}`);
  if (job.budgetMin !== null || job.budgetMax !== null) parts.push(`Budget: $${job.budgetMin ?? job.budgetMax}–$${job.budgetMax ?? job.budgetMin}`);
  if (job.deliveryDays !== null) parts.push(`Delivery period: ${job.deliveryDays} days`);
  if (job.bidCount !== null) parts.push(`Current bids: ${job.bidCount}`);
  return parts.join("\n");
}

function formatHimalayasContext(job: HimalayasPromptContext): string {
  const parts: string[] = [];
  if (job.companyName) parts.push(`Company: ${job.companyName}`);
  if (job.employmentType) parts.push(`Employment type: ${job.employmentType}`);
  if (Array.isArray(job.locationRestrictions) && job.locationRestrictions.length) parts.push(`Location restrictions: ${job.locationRestrictions.join(", ")}`);
  if (Array.isArray(job.timezoneRestriction) && job.timezoneRestriction.length) parts.push(`Timezone restrictions: ${job.timezoneRestriction.join(", ")}`);
  if (Array.isArray(job.category) && job.category.length) parts.push(`Categories: ${job.category.join(", ")}`);
  if (job.minSalary !== null || job.maxSalary !== null) parts.push(`Salary: ${job.minSalary ?? job.maxSalary}–${job.maxSalary ?? job.minSalary} ${job.currency ?? ""} ${job.salaryPeriod ?? "annual"}`.trim());
  if (job.expiresAt) parts.push(`Listing expires: ${job.expiresAt.toISOString()}`);
  return parts.join("\n");
}

function formatRemotiveContext(job: RemotivePromptContext): string {
  const parts: string[] = [];
  if (job.companyName) parts.push(`Company: ${job.companyName}`);
  if (job.category) parts.push(`Category: ${job.category}`);
  if (job.jobType) parts.push(`Job type: ${job.jobType}`);
  if (job.salary) parts.push(`Salary: ${job.salary}`);
  if (job.candidateRequiredLocation) parts.push(`Location: ${job.candidateRequiredLocation}`);
  return parts.length ? parts.join("\n") : "";
}

// Remote OK-specific prompt enrichment: company, location, tags and salary
// range give the AI full context for scoring — same philosophy as the other
// platform context blocks.
interface RemoteOkPromptContext {
  companyName: string | null;
  location: string | null;
  tags: unknown;
  salaryMin: number | null;
  salaryMax: number | null;
}

function formatRemoteOkContext(job: RemoteOkPromptContext): string {
  const parts: string[] = [];
  if (job.companyName) parts.push(`Company: ${job.companyName}`);
  if (job.location) parts.push(`Location: ${job.location}`);
  if (Array.isArray(job.tags) && job.tags.length > 0) parts.push(`Tags: ${job.tags.join(", ")}`);
  if (typeof job.salaryMin === "number" && typeof job.salaryMax === "number" && job.salaryMin > 0 && job.salaryMax > 0) {
    parts.push(`Salary range: $${job.salaryMin}–$${job.salaryMax}`);
  } else if (typeof job.salaryMin === "number" && job.salaryMin > 0) {
    parts.push(`Minimum salary: $${job.salaryMin}`);
  } else if (typeof job.salaryMax === "number" && job.salaryMax > 0) {
    parts.push(`Maximum salary: $${job.salaryMax}`);
  }
  return parts.length ? parts.join("\n") : "";
}

async function buildPromptJob(platform: PlatformSlug, jobId: string): Promise<PromptJobLike | null> {
  if (platform === "upwork") {
    const job = await prisma.upworkJob.findUnique({ where: { id: jobId } });
    if (!job) return null;
    return {
      title: job.title,
      platform: "upwork",
      description: job.description,
      keywordScore: job.keywordScore,
      platformContext: formatUpworkContext(job),
    };
  }

  if (platform === "wwr") {
    const job = await prisma.wwrJob.findUnique({ where: { id: jobId } });
    if (!job) return null;
    return {
      title: job.title,
      platform: "wwr",
      company: job.company,
      description: job.description,
      keywordScore: job.keywordScore,
      platformContext: formatWwrContext(job),
    };
  }

  if (platform === "remotive") {
    const job = await prisma.remotiveJob.findUnique({ where: { id: jobId } });
    if (!job) return null;
    return {
      title: job.title,
      platform: "remotive",
      company: job.companyName,
      description: job.description,
      keywordScore: job.keywordScore,
      platformContext: formatRemotiveContext(job),
    };
  }

  if (platform === "remoteok") {
    const job = await prisma.remoteOkJob.findUnique({ where: { id: jobId } });
    if (!job) return null;
    return {
      title: job.title,
      platform: "remoteok",
      company: job.companyName,
      description: job.description,
      keywordScore: job.keywordScore,
      platformContext: formatRemoteOkContext(job),
    };
  }

  if (platform === "himalayas") {
    const job = await prisma.himalayasJob.findUnique({ where: { id: jobId } });
    if (!job) return null;
    return { title: job.title, platform: "himalayas", company: job.companyName, description: job.description, keywordScore: job.keywordScore, platformContext: formatHimalayasContext(job) };
  }

  if (platform === "mostaql") {
    const job = await prisma.mostaqlJob.findUnique({ where: { id: jobId } });
    if (!job) return null;
    return { title: job.title, platform: "mostaql", company: job.company, description: job.description, keywordScore: job.keywordScore, platformContext: formatMostaqlContext(job) };
  }

  const job = await prisma.baaeedJob.findUnique({ where: { id: jobId } });
  if (!job) return null;
  return {
    title: job.title,
    platform: "baaeed",
    company: job.company,
    description: job.description,
    keywordScore: job.keywordScore,
  };
}

export async function processJobWithAi(
  jobId: string,
  platform: PlatformSlug
): Promise<ProcessJobWithAiResult> {
  const job = await findJob(platform, jobId);

  if (!job) {
    return { ok: false, status: "AI_FAILED", model: null, error: "Job not found" };
  }

  const ctx = await loadAiContext();
  const promptJob = await buildPromptJob(platform, jobId);
  if (!promptJob) {
    return { ok: false, status: "AI_FAILED", model: null, error: "Job not found" };
  }

  const systemPrompt = buildSystemPrompt({
    settings: ctx.settings,
    profile: ctx.profile,
    feedPromptOverride: null,
    recentProposals: ctx.recentProposals,
  });
  const userPrompt = buildUserPrompt(promptJob);

  const { ok, model: usedModel, parsed, error, attempts } = await runPrompt(ctx, systemPrompt, userPrompt);

  // Persist one AiRun row per attempt — the full audit trail (spec §7.5).
  for (const a of attempts) {
    await recordAiRun({
      jobId,
      platform,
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

  const updateData: Prisma.UpworkJobUpdateInput = {
    aiScore: ok && parsed ? parsed.ai_score : null,
    summary: ok && parsed ? parsed.summary : null,
    reasoning: ok && parsed ? parsed.reasoning : null,
    proposal: ok && parsed ? parsed.proposal : null,
  };

  if (ok && parsed) {
    // Keep APPLIED/ARCHIVED as-is on a regenerate; everything else → READY.
    const nextStatus: JobStatus =
      job.status === "APPLIED" || job.status === "ARCHIVED" ? job.status : "READY";
    await updateJob(platform, jobId, { ...updateData, status: nextStatus });
    return { ok: true, status: nextStatus, model: usedModel, error: null };
  }

  await updateJob(platform, jobId, { ...updateData, status: "AI_FAILED" });
  return { ok: false, status: "AI_FAILED", model: usedModel, error };
}
