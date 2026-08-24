import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { isPlatformSlug, type PlatformSlug } from "@/lib/platforms/types";

const jobPatchSchema = z.object({
  status: z.enum(["APPLIED", "IGNORED"]).optional(),
  proposal: z.string().optional(), // draft edit — proposals are drafts, not final copy
});

async function getRouteParams(ctx: { params: Promise<{ platform: string; id: string }> }) {
  const { platform, id } = await ctx.params;
  const slug = platform.toLowerCase();
  if (!isPlatformSlug(slug)) {
    return { error: "Unsupported platform" };
  }
  return { platform: slug as PlatformSlug, id };
}

export async function PATCH(
  request: NextRequest,
  ctx: { params: Promise<{ platform: string; id: string }> }
) {
  const route = await getRouteParams(ctx);
  if ("error" in route) {
    return NextResponse.json({ error: route.error }, { status: 400 });
  }
  const { platform, id } = route;

  const parsed = jobPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const { status, proposal } = parsed.data;

  const data = {
    ...(status ? { status } : {}),
    ...(status === "APPLIED" ? { appliedAt: new Date() } : {}),
    ...(status === "IGNORED" ? { ignoreReason: "manual" } : {}),
    ...(proposal !== undefined ? { proposal } : {}),
  };

  try {
    const job =
      platform === "wwr"
        ? await prisma.wwrJob.update({ where: { id }, data })
          : platform === "remotive"
            ? await prisma.remotiveJob.update({ where: { id }, data })
            : platform === "remoteok"
              ? await prisma.remoteOkJob.update({ where: { id }, data })
              : platform === "himalayas"
                ? await prisma.himalayasJob.update({ where: { id }, data })
                : platform === "mostaql"
                  ? await prisma.mostaqlJob.update({ where: { id }, data })
                : await prisma.baaeedJob.update({ where: { id }, data });
    return NextResponse.json({ job });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }
    throw error;
  }
}
