import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isPlatformSlug, type PlatformSlug } from "@/lib/platforms/types";
import { generateProposal } from "@/lib/ai/proposal";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// POST /api/jobs/:platform/:id/proposal — one conversational proposal turn
// (pipeline v2). Body: `{ message?, model? }`. An empty message uses the
// default ask on a fresh thread ("write a proposal") or "rewrite" on an
// existing one. The full thread is sent so the model can apply modification
// requests. Never auto-run: only the job page calls this.
const proposalSchema = z.object({
  message: z.string().trim().max(4000).optional(),
  model: z.string().trim().max(200).optional(),
});

export async function POST(
  request: NextRequest,
  ctx: { params: Promise<{ platform: string; id: string }> }
) {
  const { platform, id } = await ctx.params;
  const slug = platform.toLowerCase();
  if (!isPlatformSlug(slug)) {
    return NextResponse.json({ error: "Unsupported platform" }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = proposalSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 }
    );
  }

  const result = await generateProposal({
    platform: slug as PlatformSlug,
    jobId: id,
    message: parsed.data.message ?? null,
    model: parsed.data.model ?? null,
  });

  return NextResponse.json({ result });
}
