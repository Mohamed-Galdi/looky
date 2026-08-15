import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { isPlatformSlug } from "@/lib/platforms/types";

const scoringRulePatchSchema = z.object({
  keyword: z.string().trim().min(1).max(100).optional(),
  weight: z.number().int().min(-1000).max(1000).optional(),
  enabled: z.boolean().optional(),
  platform: z
    .string()
    .trim()
    .toLowerCase()
    .refine(isPlatformSlug, "Unsupported platform")
    .optional(),
});

export async function PATCH(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;

  const body = await request.json().catch(() => null);
  const parsed = scoringRulePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 }
    );
  }

  try {
    const rule = await prisma.scoringRule.update({
      where: { id },
      data: parsed.data,
    });
    return NextResponse.json(rule);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json({ error: "Rule not found" }, { status: 404 });
    }
    throw error;
  }
}

export async function DELETE(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;

  try {
    await prisma.scoringRule.delete({ where: { id } });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json({ error: "Rule not found" }, { status: 404 });
    }
    throw error;
  }

  return NextResponse.json({ ok: true });
}
