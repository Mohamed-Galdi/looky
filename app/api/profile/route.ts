import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";

// PATCH /api/profile (spec §8) — partial update of the single Profile row
// (id = 1). Structured list fields (education, experience, …) are stored as
// arrays of plain objects; empty strings / empty rows are normalized away.

const row = z.record(z.string(), z.string());

const profilePatchSchema = z.object({
  aboutMe: z.string().nullable().optional(),
  careerSummary: z.string().nullable().optional(),
  education: z.array(row).nullable().optional(),
  diplomas: z.array(row).nullable().optional(),
  experience: z.array(row).nullable().optional(),
  projects: z.array(row).nullable().optional(),
  skills: z.array(z.string()).nullable().optional(),
  languages: z.array(row).nullable().optional(),
  certifications: z.array(row).nullable().optional(),
  github: z.string().nullable().optional(),
  portfolio: z.string().nullable().optional(),
  linkedin: z.string().nullable().optional(),
  proposalStyle: z.string().nullable().optional(),
});

function normalizeText(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function normalizeList(
  value: Record<string, string>[] | null | undefined
): Record<string, string>[] | null | undefined {
  if (value === undefined) return undefined;
  if (!value || value.length === 0) return null;
  return value
    .map((entry) =>
      Object.fromEntries(
        Object.entries(entry).map(([key, val]) => [key, (val ?? "").trim()])
      )
    )
    .filter((entry) => Object.values(entry).some((val) => val !== ""));
}

export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = profilePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid body" },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const data: Record<string, unknown> = {};

  for (const key of ["aboutMe", "careerSummary", "github", "portfolio", "linkedin", "proposalStyle"] as const) {
    const normalized = normalizeText(input[key]);
    if (normalized !== undefined) data[key] = normalized;
  }
  for (const key of ["education", "diplomas", "experience", "projects", "languages", "certifications"] as const) {
    const normalized = normalizeList(input[key]);
    if (normalized !== undefined) data[key] = normalized;
  }
  if (input.skills !== undefined && input.skills !== null) {
    data.skills = input.skills.map((skill) => skill.trim()).filter(Boolean);
  }

  const profile = await prisma.profile.upsert({
    where: { id: 1 },
    update: data,
    create: { id: 1, ...data },
  });

  return NextResponse.json({ profile });
}
