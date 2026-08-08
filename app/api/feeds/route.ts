import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";

const platformSlug = /^[a-z0-9][a-z0-9-]*$/;

const feedSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  platform: z
    .string()
    .trim()
    .toLowerCase()
    .regex(platformSlug, "Platform must be a lowercase slug, e.g. baaeed"),
  rssUrl: z.string().trim().url("RSS URL must be a valid URL"),
  enabled: z.boolean().optional().default(true),
  checkInterval: z.number().int().min(60).max(86400).optional(),
  promptOverride: z.string().trim().max(4000).optional().nullable(),
});

export async function GET() {
  const feeds = await prisma.feed.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { jobs: true } } },
  });
  return NextResponse.json(feeds);
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = feedSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 }
    );
  }

  const existing = await prisma.feed.findUnique({
    where: { platform: parsed.data.platform },
  });
  if (existing) {
    return NextResponse.json(
      { error: `A feed with platform "${parsed.data.platform}" already exists` },
      { status: 409 }
    );
  }

  const feed = await prisma.feed.create({ data: parsed.data });
  return NextResponse.json(feed, { status: 201 });
}
