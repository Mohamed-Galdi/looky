import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loadAiContext, runPrompt } from "@/lib/ai/pipeline";
import { buildSystemPrompt, buildUserPrompt } from "@/lib/ai/prompts";

// POST /api/settings/test-prompt (spec §8) — runs the current system/proposal
// prompts against a pasted sample description and returns the parsed result.
// Nothing is persisted: no Job, no AiRun.

const testPromptSchema = z.object({
  sampleDescription: z.string().trim().min(1, "Sample description is required").max(20000),
});

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = testPromptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 }
    );
  }

  const ctx = await loadAiContext();
  if (!ctx.apiKey) {
    return NextResponse.json(
      { error: "No OpenRouter API key configured (set it in Settings → AI or the OPENROUTER_API_KEY env var)." },
      { status: 400 }
    );
  }

  const sampleJob = {
    title: "Sample job",
    platform: "test",
    company: null,
    description: parsed.data.sampleDescription,
    keywordScore: 0,
  };

  const systemPrompt = buildSystemPrompt({
    settings: ctx.settings,
    profile: ctx.profile,
    feedPromptOverride: null,
    recentProposals: ctx.recentProposals,
  });
  const userPrompt = buildUserPrompt(sampleJob);

  const result = await runPrompt(ctx, systemPrompt, userPrompt);

  if (!result.ok || !result.parsed) {
    return NextResponse.json({
      ok: false,
      error: result.error ?? "AI call failed",
      model: result.model,
    });
  }

  return NextResponse.json({
    ok: true,
    model: result.model,
    latencyMs: result.attempts.reduce((sum, a) => sum + a.latencyMs, 0),
    parsed: result.parsed,
    raw: result.raw,
  });
}
