import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

const platformSlug = /^[a-z0-9][a-z0-9-]*$/;

const feedPatchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  platform: z
    .string()
    .trim()
    .toLowerCase()
    .regex(platformSlug, "Platform must be a lowercase slug, e.g. baaeed")
    .optional(),
  rssUrl: z.string().trim().url("RSS URL must be a valid URL").optional(),
  enabled: z.boolean().optional(),
  checkInterval: z.number().int().min(60).max(86400).optional(),
  promptOverride: z.string().trim().max(4000).nullable().optional(),
});

async function getParams(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return id;
}

export async function PATCH(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const id = await getParams(request, ctx);

  const body = await request.json().catch(() => null);
  const parsed = feedPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 }
    );
  }

  if (parsed.data.platform) {
    const existing = await prisma.feed.findUnique({
      where: { platform: parsed.data.platform },
    });
    if (existing && existing.id !== id) {
      return NextResponse.json(
        { error: `A feed with platform "${parsed.data.platform}" already exists` },
        { status: 409 }
      );
    }
  }

  try {
    const feed = await prisma.feed.update({ where: { id }, data: parsed.data });
    return NextResponse.json(feed);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json({ error: "Feed not found" }, { status: 404 });
    }
    throw error;
  }
}

export async function DELETE(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const id = await getParams(request, ctx);

  const feed = await prisma.feed.findUnique({ where: { id } });
  if (!feed) {
    return NextResponse.json({ error: "Feed not found" }, { status: 404 });
  }

  const jobCount = await prisma.job.count({ where: { feedId: id } });
  if (jobCount > 0) {
    return NextResponse.json(
      {
        error: `This feed has ${jobCount} job(s). Deleting feeds with history isn't supported yet — disable the feed instead.`,
      },
      { status: 409 }
    );
  }

  await prisma.feed.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
