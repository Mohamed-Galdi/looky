import { prisma } from "@/lib/db/prisma";
import { ProfileForm, type ProfileFormData } from "@/components/settings/profile-form";

export const dynamic = "force-dynamic";

function toFormRows(value: unknown): Record<string, string>[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => {
    if (typeof entry !== "object" || entry === null) return {};
    const record = entry as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(record).map(([key, val]) => [key, typeof val === "string" ? val : String(val ?? "")])
    );
  });
}

export default async function ProfileSettingsPage() {
  const profile = await prisma.profile.findUnique({ where: { id: 1 } });

  const initial: ProfileFormData = {
    aboutMe: profile?.aboutMe ?? "",
    careerSummary: profile?.careerSummary ?? "",
    education: toFormRows(profile?.education),
    diplomas: toFormRows(profile?.diplomas),
    experience: toFormRows(profile?.experience),
    projects: toFormRows(profile?.projects),
    skills: Array.isArray(profile?.skills) ? (profile!.skills as string[]) : [],
    languages: toFormRows(profile?.languages),
    certifications: toFormRows(profile?.certifications),
    github: profile?.github ?? "",
    portfolio: profile?.portfolio ?? "",
    linkedin: profile?.linkedin ?? "",
    proposalStyle: profile?.proposalStyle ?? "",
  };

  return <ProfileForm initial={initial} />;
}
