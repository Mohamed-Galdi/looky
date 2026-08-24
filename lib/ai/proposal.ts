import { prisma } from "@/lib/db/prisma";
import type { Profile, Settings } from "@prisma/client";
import type { PlatformSlug } from "@/lib/platforms/types";
import { findJob, updateJob } from "@/lib/jobs";
import { callOpenRouter, type OpenRouterMessage } from "./client";
import {
  buildSystemPrompt,
  buildUserPrompt,
  type PromptJobLike,
} from "./prompts";

// Pipeline v2 proposal generation (docs/pipeline_v2_notify_first.md). Nothing
// here runs at ingest — the user clicks "Generate" on a job page, optionally
// adds custom instructions, picks one of the enabled free models, and can
// refine the result by replying. Every turn is persisted as a ProposalMessage
// so the full audit trail survives, and the job's `proposal` draft always
// points at the latest successful answer. A failed turn never destroys an
// existing draft. Never throws — callers render the error from the result.

export interface ProposalContext {
  settings: Settings | null;
  profile: Profile | null;
  recentProposals: string[];
  apiKey: string | null;
}

export async function loadProposalContext(): Promise<ProposalContext> {
  const [settings, profile] = await Promise.all([
    prisma.settings.findUnique({ where: { id: 1 } }),
    prisma.profile.findUnique({ where: { id: 1 } }),
  ]);

  // AI Memory: the 5 most recent APPLIED proposals across every platform,
  // injected into the system prompt placeholder for a consistent voice.
  const [baaeedApplied, wwrApplied, remotiveApplied, remoteokApplied, himalayasApplied, mostaqlApplied] = await Promise.all([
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

const DEFAULT_MODEL = "openai/gpt-oss-20b:free";

// Resolves which model a generation uses: an explicit pick validated against
// the enabled ProposalModel rows, else the oldest enabled model, else the
// built-in default slug.
export async function resolveProposalModel(requested?: string | null): Promise<string | null> {
  const models = await prisma.proposalModel.findMany({
    where: { enabled: true },
    orderBy: { createdAt: "asc" },
  });

  if (requested) {
    const match = models.find((m) => m.model === requested);
    return match ? match.model : null;
  }
  return models[0]?.model ?? DEFAULT_MODEL;
}

// WWR-specific prompt enrichment: region, country, state, category, type and
// skills are appended so the AI can write with full context. `expiresAt` tells
// the AI how long the listing stays open.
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
// location restriction give the AI full context.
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
// range give the AI full context — same philosophy as the other platform
// context blocks.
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

const INITIAL_INSTRUCTION = "Write a proposal for this job.";
const REGENERATE_INSTRUCTION = "Rewrite the proposal.";

async function recordMessage(params: {
  jobId: string;
  platform: PlatformSlug;
  role: "user" | "assistant";
  content: string;
  model?: string | null;
  success?: boolean | null;
  errorMessage?: string | null;
  latencyMs?: number | null;
}) {
  await prisma.proposalMessage.create({
    data: {
      jobId: params.jobId,
      platform: params.platform,
      role: params.role,
      content: params.content,
      model: params.model ?? null,
      success: params.success ?? null,
      errorMessage: params.errorMessage ?? null,
      latencyMs: params.latencyMs ?? null,
    },
  });
}

export interface GenerateProposalResult {
  ok: boolean;
  model: string | null;
  proposal: string | null;
  error: string | null;
}

// One conversational turn. `message` is the user's custom instruction — empty
// means "default ask" on a fresh thread or "rewrite" on an existing one. The
// job listing itself is re-injected invisibly on every call so the thread only
// stores human-readable turns.
export async function generateProposal(params: {
  platform: PlatformSlug;
  jobId: string;
  message?: string | null;
  model?: string | null;
}): Promise<GenerateProposalResult> {
  const job = await findJob(params.platform, params.jobId);
  if (!job) {
    return { ok: false, model: null, proposal: null, error: "Job not found" };
  }

  const model = await resolveProposalModel(params.model);
  if (params.model && !model) {
    return {
      ok: false,
      model: null,
      proposal: null,
      error: "The selected model is not available — pick another one in the model list.",
    };
  }
  const ctx = await loadProposalContext();
  if (!ctx.apiKey) {
    return {
      ok: false,
      model,
      proposal: null,
      error: "No OpenRouter API key configured (set it in Settings → AI or the OPENROUTER_API_KEY env var).",
    };
  }

  const promptJob = await buildPromptJob(params.platform, params.jobId);
  if (!promptJob) {
    return { ok: false, model, proposal: null, error: "Job not found" };
  }

  const thread = await prisma.proposalMessage.findMany({
    where: { platform: params.platform, jobId: params.jobId },
    orderBy: { createdAt: "asc" },
  });

  const hasSuccessfulAnswer = thread.some((m) => m.role === "assistant" && m.success);
  const trimmedMessage = params.message?.trim() || "";
  const userContent =
    trimmedMessage || (hasSuccessfulAnswer ? REGENERATE_INSTRUCTION : INITIAL_INSTRUCTION);

  await recordMessage({
    jobId: params.jobId,
    platform: params.platform,
    role: "user",
    content: userContent,
  });

  const apiMessages: OpenRouterMessage[] = [
    {
      role: "system",
      content: buildSystemPrompt({
        settings: ctx.settings,
        profile: ctx.profile,
        feedPromptOverride: null,
        recentProposals: ctx.recentProposals,
      }),
    },
    // Invisible context block — keeps the listing fresh in every turn without
    // cluttering the stored thread with duplicated job text.
    { role: "user", content: buildUserPrompt(promptJob) },
    ...thread
      .filter((m) => m.role === "assistant" ? m.success === true : true)
      .map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
    { role: "user", content: userContent },
  ];

  const started = Date.now();
  try {
    const result = await callOpenRouter({
      model: model ?? DEFAULT_MODEL,
      apiKey: ctx.apiKey,
      messages: apiMessages,
      temperature: ctx.settings?.aiTemperature ?? 0.6,
      maxTokens: ctx.settings?.aiMaxTokens ?? 1500,
    });
    const latencyMs = Date.now() - started;

    await recordMessage({
      jobId: params.jobId,
      platform: params.platform,
      role: "assistant",
      content: result.raw,
      model,
      success: true,
      latencyMs,
    });

    // Preserve APPLIED/ARCHIVED jobs' status; just refresh the draft.
    await updateJob(params.platform, params.jobId, { proposal: result.raw });

    return { ok: true, model, proposal: result.raw, error: null };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    await recordMessage({
      jobId: params.jobId,
      platform: params.platform,
      role: "assistant",
      content: "",
      model,
      success: false,
      errorMessage,
      latencyMs: Date.now() - started,
    });
    return { ok: false, model, proposal: null, error: errorMessage };
  }
}
