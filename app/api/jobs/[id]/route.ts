import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

const jobPatchSchema = z.object({
  status: z.enum(["APPLIED", "IGNORED"]).optional(),
  proposal: z.string().optional(), // draft edit — proposals are drafts, not final copy
});

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const parsed = jobPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const { status, proposal } = parsed.data;

  try {
    const job = await prisma.job.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(status === "APPLIED" ? { appliedAt: new Date() } : {}),
        ...(status === "IGNORED" ? { ignoreReason: "manual" } : {}),
        ...(proposal !== undefined ? { proposal } : {}),
      },
    });
    return NextResponse.json({ job });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }
    throw error;
  }
}
