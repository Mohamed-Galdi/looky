import type { Prisma } from "@prisma/client";

// Prompt construction (Architecture spec §7.2). The system prompt is an editable
// template stored on Settings (or the default below) with {{placeholders}} that
// get filled at run time: the developer profile, recent proposals (AI Memory,
// spec §7.6), and the platform prompt override.
//
// {{summaryInstructions}} / {{proposalInstructions}} let you override just the
// summary or proposal instructions (Settings.summaryPrompt / proposalPrompt)
// without rewriting the whole system prompt — the "Test Prompt" iteration loop.

const DEFAULT_SYSTEM_PROMPT = `You are a freelance job-matching assistant. You will be given the profile
of a freelance developer and a single job listing. Evaluate fit and produce
a proposal in their voice.

Language rule: write the proposal in the same language as the job posting.
Support English, French, and Arabic. If the posting mixes languages, follow
the dominant language used in the posting.

## Developer profile
{{profile}}

## Recent proposals (for consistent voice)
{{recentProposals}}

{{feedPromptOverride}}

## Summary instructions
{{summaryInstructions}}

## Proposal instructions
{{proposalInstructions}}

Respond with ONLY valid JSON matching this shape, no markdown fences:
{
  "ai_score": <integer 0-100>,
  "summary": "<2-3 sentence plain summary of the job>",
  "reasoning": "<why this score — 2-4 sentences, specific to this job>",
  "proposal": "<the full proposal text, ready to send>"
}`;

export interface PromptProfileLike {
  aboutMe?: string | null;
  careerSummary?: string | null;
  education?: Prisma.JsonValue | null;
  diplomas?: Prisma.JsonValue | null;
  experience?: Prisma.JsonValue | null;
  projects?: Prisma.JsonValue | null;
  skills?: Prisma.JsonValue | null;
  languages?: Prisma.JsonValue | null;
  certifications?: Prisma.JsonValue | null;
  github?: string | null;
  portfolio?: string | null;
  linkedin?: string | null;
  proposalStyle?: string | null;
}

export interface PromptJobLike {
  title: string;
  platform: string;
  company?: string | null;
  description: string;
  keywordScore: number;
}

function stringList(value: Prisma.JsonValue | null | undefined): string {
  if (Array.isArray(value)) {
    return value.filter((v): v is string => typeof v === "string").join(", ");
  }
  return "";
}

function jsonList(value: Prisma.JsonValue | null | undefined, fields: string[]): string {
  if (!Array.isArray(value)) return "";
  return value
    .map((entry) => {
      if (typeof entry !== "object" || entry === null) return "";
      const rec = entry as Record<string, unknown>;
      return fields
        .map((f) => rec[f])
        .filter((v): v is string | number => typeof v === "string" || typeof v === "number")
        .join(" — ")
        .trim();
    })
    .filter(Boolean)
    .join("\n");
}

export function renderProfile(profile: PromptProfileLike | null | undefined): string {
  if (!profile) return "No profile configured yet.";
  const parts: string[] = [];

  if (profile.aboutMe) parts.push(`About: ${profile.aboutMe}`);
  if (profile.careerSummary) parts.push(`Summary: ${profile.careerSummary}`);
  const skills = stringList(profile.skills);
  if (skills) parts.push(`Skills: ${skills}`);
  const education = jsonList(profile.education, ["degree", "institution", "year"]);
  if (education) parts.push(`Education:\n${education}`);
  const diplomas = jsonList(profile.diplomas, ["title", "institution", "year"]);
  if (diplomas) parts.push(`Diplomas:\n${diplomas}`);
  const experience = jsonList(profile.experience, ["title", "company", "period", "description"]);
  if (experience) parts.push(`Experience:\n${experience}`);
  const projects = jsonList(profile.projects, ["name", "description", "link"]);
  if (projects) parts.push(`Projects:\n${projects}`);
  const languages = jsonList(profile.languages, ["language", "level"]);
  if (languages) parts.push(`Languages:\n${languages}`);
  const certifications = jsonList(profile.certifications, ["name", "issuer", "year"]);
  if (certifications) parts.push(`Certifications:\n${certifications}`);
  if (profile.github) parts.push(`GitHub: ${profile.github}`);
  if (profile.portfolio) parts.push(`Portfolio: ${profile.portfolio}`);
  if (profile.linkedin) parts.push(`LinkedIn: ${profile.linkedin}`);
  if (profile.proposalStyle) parts.push(`Preferred proposal style: ${profile.proposalStyle}`);

  return parts.length ? parts.join("\n\n") : "No profile configured yet.";
}

export interface BuildSystemPromptParams {
  settings: {
    systemPrompt?: string | null;
    summaryPrompt?: string | null;
    proposalPrompt?: string | null;
  } | null;
  profile: PromptProfileLike | null | undefined;
  feedPromptOverride?: string | null;
  recentProposals: string[]; // proposal texts from recent APPLIED jobs
}

export function buildSystemPrompt({
  settings,
  profile,
  feedPromptOverride,
  recentProposals,
}: BuildSystemPromptParams): string {
  const template =
    settings?.systemPrompt?.trim() || DEFAULT_SYSTEM_PROMPT;

  const profileText = renderProfile(profile);
  const recentText =
    recentProposals.length > 0
      ? recentProposals.map((p) => `---\n${p}`).join("\n\n")
      : "No previous proposals yet.";

  const summaryInstructions =
    settings?.summaryPrompt?.trim() ||
    "Write a 2-3 sentence plain summary of the job (what it is, what they need, who it's for).";

  const proposalInstructions =
    settings?.proposalPrompt?.trim() ||
    "Write the full proposal text, ready to send, in the same language as the job posting.";

  return template
    .replaceAll("{{profile}}", profileText)
    .replaceAll("{{recentProposals}}", recentText)
    .replaceAll("{{feedPromptOverride}}", feedPromptOverride?.trim() || "")
    .replaceAll("{{summaryInstructions}}", summaryInstructions)
    .replaceAll("{{proposalInstructions}}", proposalInstructions);
}

export function buildUserPrompt(job: PromptJobLike): string {
  return [
    `Job title: ${job.title}`,
    `Platform: ${job.platform}`,
    `Company: ${job.company ?? "—"}`,
    `Keyword score: ${job.keywordScore}`,
    "",
    "Description:",
    job.description,
  ].join("\n");
}
