import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loadProposalContext, resolveProposalModel } from "@/lib/ai/proposal";
import { callOpenRouter } from "@/lib/ai/client";
import { buildSystemPrompt, buildUserPrompt } from "@/lib/ai/prompts";

// POST /api/settings/test-prompt — runs the current proposal prompts against a
// pasted sample description and returns the raw model output. Nothing is
// persisted: no Job, no ProposalMessage.

const testPromptSchema = z.object({
  sampleDescription: z.string().trim().min(1, "Sample description is required").max(20000),
  model: z.string().trim().max(200).optional(),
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

  const ctx = await loadProposalContext();
  if (!ctx.apiKey) {
    return NextResponse.json(
      { error: "No OpenRouter API key configured (set it in Settings → AI or the OPENROUTER_API_KEY env var)." },
      { status: 400 }
    );
  }

  const model = await resolveProposalModel(parsed.data.model);
  if (parsed.data.model && !model) {
    return NextResponse.json({ error: "The selected model is not available." }, { status: 400 });
  }

  const sampleJob = {
    title: "Sample job",
    platform: "test",
    company: null,
    description: parsed.data.sampleDescription,
    keywordScore: 0,
  };

  try {
    const result = await callOpenRouter({
      model: model!,
      apiKey: ctx.apiKey,
      messages: [
        {
          role: "system",
          content: buildSystemPrompt({
            settings: ctx.settings,
            profile: ctx.profile,
            feedPromptOverride: null,
            recentProposals: ctx.recentProposals,
          }),
        },
        {
          role: "user",
          content: [
            buildUserPrompt(sampleJob),
            "",
            "Write a proposal for this job.",
          ].join("\n"),
        },
      ],
      temperature: ctx.settings?.aiTemperature ?? 0.6,
      maxTokens: ctx.settings?.aiMaxTokens ?? 1500,
    });

    return NextResponse.json({
      ok: true,
      model,
      latencyMs: result.latencyMs,
      raw: result.raw,
    });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      model,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
