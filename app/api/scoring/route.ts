import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { isPlatformSlug } from "@/lib/platforms/types";

const scoringRuleSchema = z.object({
  keyword: z.string().trim().min(1, "Keyword is required").max(100),
  weight: z.number().int().min(-1000).max(1000),
  enabled: z.boolean().optional().default(true),
  platform: z
    .string()
    .trim()
    .toLowerCase()
    .refine(isPlatformSlug, "Unsupported platform")
    .default("baaeed"),
});

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const platform = url.searchParams.get("platform")?.toLowerCase();

  const rules = await prisma.scoringRule.findMany({
    where: platform && isPlatformSlug(platform) ? { platform } : undefined,
    orderBy: [{ keyword: "asc" }, { createdAt: "asc" }],
  });
  return NextResponse.json(rules);
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = scoringRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 }
    );
  }

  const rule = await prisma.scoringRule.create({ data: parsed.data });
  return NextResponse.json(rule, { status: 201 });
}
