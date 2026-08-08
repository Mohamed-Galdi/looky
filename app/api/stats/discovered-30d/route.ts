import { NextResponse } from "next/server";
import { getDiscovered30d } from "@/lib/stats";

export async function GET() {
  return NextResponse.json(await getDiscovered30d());
}
