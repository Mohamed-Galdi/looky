import { NextResponse } from "next/server";
import { getApplicationsByPlatform } from "@/lib/stats";

export async function GET() {
  return NextResponse.json(await getApplicationsByPlatform());
}
