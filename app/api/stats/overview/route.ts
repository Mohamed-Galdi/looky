import { NextResponse } from "next/server";
import { getStatsOverview } from "@/lib/stats";

export async function GET() {
  return NextResponse.json(await getStatsOverview());
}
