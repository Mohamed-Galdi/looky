import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/password";

const loginBodySchema = z.object({
  password: z.string().min(1),
});

export async function POST(request: NextRequest) {
  // Fixed delay on every attempt, failed or not — blunts brute-force scanning.
  await new Promise((resolve) => setTimeout(resolve, 500));

  const body = await request.json().catch(() => null);
  const parsed = loginBodySchema.safeParse(body);

  if (!parsed.success || !(await verifyPassword(parsed.data.password))) {
    return NextResponse.json({ error: "Invalid password" }, { status: 401 });
  }

  const session = await getSession();
  session.isLoggedIn = true;
  await session.save();

  return NextResponse.json({ ok: true });
}
