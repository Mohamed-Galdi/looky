import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";

const scoringRuleSchema = z.object({
  keyword: z.string().trim().min(1, "Keyword is required").max(100),
  weight: z.number().int().min(-1000).max(1000),
  enabled: z.boolean().optional().default(true),
});

export async function GET() {
  const rules = await prisma.scoringRule.findMany({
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
