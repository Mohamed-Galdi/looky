"use client";

import { useState } from "react";
import { Check, CircleX, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

// Full CV editor (spec §9.5, roadmap Phase 7). Structured list fields use a
// repeatable-row editor instead of raw JSON textareas.

export interface ProfileFormData {
  aboutMe: string;
  careerSummary: string;
  education: Record<string, string>[];
  diplomas: Record<string, string>[];
  experience: Record<string, string>[];
  projects: Record<string, string>[];
  skills: string[];
  languages: Record<string, string>[];
  certifications: Record<string, string>[];
  github: string;
  portfolio: string;
  linkedin: string;
  proposalStyle: string;
}

interface ProfileFormProps {
  initial: ProfileFormData;
}

interface RowField {
  key: string;
  label: string;
  placeholder?: string;
}

interface ListEditorProps {
  title: string;
  hint?: string;
  fields: RowField[];
  rows: Record<string, string>[];
  onChange: (rows: Record<string, string>[]) => void;
}

function ListEditor({ title, hint, fields, rows, onChange }: ListEditorProps) {
  function updateRow(index: number, key: string, value: string) {
    onChange(rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  }

  function removeRow(index: number) {
    onChange(rows.filter((_, i) => i !== index));
  }

  function addRow() {
    onChange([...rows, Object.fromEntries(fields.map((f) => [f.key, ""]))]);
  }

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">{title}</p>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={addRow}>
          <Plus />
          Add
        </Button>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
          None yet — click &quot;Add&quot; to create an entry.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((row, index) => (
            <div key={index} className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2">
              {fields.map((field) => (
                <div key={field.key} className="flex min-w-36 flex-1 flex-col gap-1">
                  <span className="text-xs text-muted-foreground">{field.label}</span>
                  <Input
                    value={row[field.key] ?? ""}
                    onChange={(e) => updateRow(index, field.key, e.target.value)}
                    placeholder={field.placeholder}
                    className="h-8"
                  />
                </div>
              ))}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mt-4 size-8"
                aria-label={`Remove ${title} row`}
                onClick={() => removeRow(index)}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function ProfileForm({ initial }: ProfileFormProps) {
  const [form, setForm] = useState<ProfileFormData>(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof ProfileFormData>(key: K, value: ProfileFormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
  }

  async function save() {
    setSaving(true);
    setSaved(false);
    setError(null);

    const payload = {
      aboutMe: form.aboutMe || null,
      careerSummary: form.careerSummary || null,
      education: form.education,
      diplomas: form.diplomas,
      experience: form.experience,
      projects: form.projects,
      skills: form.skills,
      languages: form.languages,
      certifications: form.certifications,
      github: form.github || null,
      portfolio: form.portfolio || null,
      linkedin: form.linkedin || null,
      proposalStyle: form.proposalStyle || null,
    };

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Failed to save profile");
        return;
      }
      setSaved(true);
    } catch {
      setError("Failed to save profile");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <CircleX className="size-4" />
          {error}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="profile-about">About me</Label>
          <Textarea
            id="profile-about"
            value={form.aboutMe}
            onChange={(e) => update("aboutMe", e.target.value)}
            rows={4}
            placeholder="A short intro — who you are and what you do."
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="profile-summary">Career summary</Label>
          <Textarea
            id="profile-summary"
            value={form.careerSummary}
            onChange={(e) => update("careerSummary", e.target.value)}
            rows={4}
            placeholder="Your experience in a paragraph."
          />
        </div>
      </section>

      <ListEditor
        title="Education"
        hint="Degrees and diplomas from universities."
        fields={[
          { key: "degree", label: "Degree", placeholder: "B.Sc. Computer Science" },
          { key: "institution", label: "Institution", placeholder: "University of …" },
          { key: "year", label: "Year", placeholder: "2018" },
        ]}
        rows={form.education}
        onChange={(rows) => update("education", rows)}
      />

      <ListEditor
        title="Diplomas"
        hint="Professional or technical certifications."
        fields={[
          { key: "title", label: "Title", placeholder: "AWS Solutions Architect" },
          { key: "institution", label: "Issuer", placeholder: "Amazon" },
          { key: "year", label: "Year", placeholder: "2022" },
        ]}
        rows={form.diplomas}
        onChange={(rows) => update("diplomas", rows)}
      />

      <ListEditor
        title="Experience"
        hint="Work history, most recent first."
        fields={[
          { key: "title", label: "Title", placeholder: "Senior Developer" },
          { key: "company", label: "Company", placeholder: "Acme" },
          { key: "period", label: "Period", placeholder: "2021 – present" },
          { key: "description", label: "Description", placeholder: "What you did" },
        ]}
        rows={form.experience}
        onChange={(rows) => update("experience", rows)}
      />

      <ListEditor
        title="Projects"
        hint="Notable personal or open-source work."
        fields={[
          { key: "name", label: "Name", placeholder: "Looky" },
          { key: "description", label: "Description", placeholder: "What it does" },
          { key: "link", label: "Link", placeholder: "https://…" },
        ]}
        rows={form.projects}
        onChange={(rows) => update("projects", rows)}
      />

      <section className="grid gap-1.5">
        <Label htmlFor="profile-skills">Skills</Label>
        <Textarea
          id="profile-skills"
          value={form.skills.join("\n")}
          onChange={(e) =>
            update(
              "skills",
              e.target.value.split("\n").map((s) => s.trim()).filter(Boolean)
            )
          }
          rows={4}
          placeholder={"Laravel\nPHP\nVue\nMySQL"}
        />
        <p className="text-xs text-muted-foreground">One skill per line.</p>
      </section>

      <ListEditor
        title="Languages"
        hint="Natural languages you work in."
        fields={[
          { key: "language", label: "Language", placeholder: "English" },
          { key: "level", label: "Level", placeholder: "Native / Fluent" },
        ]}
        rows={form.languages}
        onChange={(rows) => update("languages", rows)}
      />

      <ListEditor
        title="Certifications"
        hint="Courses and certifications."
        fields={[
          { key: "name", label: "Name", placeholder: "Laravel Certified" },
          { key: "issuer", label: "Issuer", placeholder: "…" },
          { key: "year", label: "Year", placeholder: "2023" },
        ]}
        rows={form.certifications}
        onChange={(rows) => update("certifications", rows)}
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="profile-github">GitHub</Label>
          <Input
            id="profile-github"
            value={form.github}
            onChange={(e) => update("github", e.target.value)}
            placeholder="https://github.com/you"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="profile-portfolio">Portfolio</Label>
          <Input
            id="profile-portfolio"
            value={form.portfolio}
            onChange={(e) => update("portfolio", e.target.value)}
            placeholder="https://you.dev"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="profile-linkedin">LinkedIn</Label>
          <Input
            id="profile-linkedin"
            value={form.linkedin}
            onChange={(e) => update("linkedin", e.target.value)}
            placeholder="https://linkedin.com/in/you"
          />
        </div>
      </section>

      <section className="grid gap-1.5">
        <Label htmlFor="profile-style">Preferred proposal style</Label>
        <Textarea
          id="profile-style"
          value={form.proposalStyle}
          onChange={(e) => update("proposalStyle", e.target.value)}
          rows={3}
          placeholder="Tone, length, and structure preferences for generated proposals."
        />
        <p className="text-xs text-muted-foreground">
          Free-text notes injected into every AI prompt — e.g. &quot;short and direct&quot; or
          &quot;start with a relevant project&quot;.
        </p>
      </section>

      <div>
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : saved ? <Check /> : null}
          {saved ? "Saved" : "Save profile"}
        </Button>
      </div>
    </div>
  );
}
