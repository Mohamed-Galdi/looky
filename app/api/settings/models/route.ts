import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

// Manage the free OpenRouter models offered in the proposal generator's model
// picker (Settings → Proposal Models). Seeded defaults live in prisma/seed.ts.

const createSchema = z.object({
  model: z
    .string()
    .trim()
    .min(1, "Model id is required")
    .max(200)
    .regex(/^[\w.\/:-]+$/, "Model ids look like 'vendor/model:variant'"),
});

const patchSchema = z.object({
  id: z.string().min(1),
  enabled: z.boolean(),
});

export async function GET() {
  const models = await prisma.proposalModel.findMany({
    orderBy: [{ createdAt: "asc" }],
  });
  return NextResponse.json({ models });
}

export async function POST(request: NextRequest) {
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 }
    );
  }

  const existing = await prisma.proposalModel.findUnique({
    where: { model: parsed.data.model },
  });
  if (existing) {
    return NextResponse.json({ error: "This model is already in the list" }, { status: 409 });
  }

  const created = await prisma.proposalModel.create({ data: { model: parsed.data.model } });
  return NextResponse.json({ model: created });
}

export async function PATCH(request: NextRequest) {
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  try {
    const updated = await prisma.proposalModel.update({
      where: { id: parsed.data.id },
      data: { enabled: parsed.data.enabled },
    });
    return NextResponse.json({ model: updated });
  } catch {
    return NextResponse.json({ error: "Model not found" }, { status: 404 });
  }
}

export async function DELETE(request: NextRequest) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  try {
    await prisma.proposalModel.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Model not found" }, { status: 404 });
  }
}
