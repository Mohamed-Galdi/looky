import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loadFeed } from "@/lib/rss/fetcher";

const testFeedSchema = z.object({
  rssUrl: z.string().trim().url("RSS URL must be a valid URL"),
});

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = testFeedSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 }
    );
  }

  try {
    const feed = await loadFeed(parsed.data.rssUrl);
    return NextResponse.json({
      ok: true,
      feedTitle: feed.title ?? null,
      itemCount: feed.items.length,
      firstItem: feed.items[0] ?? null,
    });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
