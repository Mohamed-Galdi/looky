import { NextResponse } from "next/server";
import { runRetentionArchive } from "@/lib/archive";

// POST /api/maintenance/archive (roadmap Phase 7) — manual trigger for the
// history retention job: moves jobs older than historyRetentionDays to
// ARCHIVED. Session-authenticated (middleware), safe to run any time — it only
// touches non-APPLIED, non-ARCHIVED jobs past the retention window.

export const dynamic = "force-dynamic";

export async function POST() {
  const result = await runRetentionArchive();
  return NextResponse.json({ ok: true, ...result });
}
