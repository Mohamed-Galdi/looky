"use client";

import { useState } from "react";
import { Check, CircleX, Download, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

// Full CV editor (spec §9.5, roadmap Phase 7). Structured list fields use a
// repeatable-row editor instead of raw JSON textareas.

export interface ProfileFormData {
  aboutMe: string;
  education: Record<string, string>[];
  experience: Record<string, string>[];
  projects: Record<string, string>[];
  skills: string[];
  languages: Record<string, string>[];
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
  full?: boolean;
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
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {hint && <CardDescription>{hint}</CardDescription>}
        <CardAction>
          <Button type="button" variant="outline" size="sm" onClick={addRow}>
            <Plus />
            Add
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
            None yet — click &quot;Add&quot; to create an entry.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {rows.map((row, index) => (
              <div key={index} className="rounded-lg border bg-muted/20 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {title} {index + 1}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={`Remove ${title} row ${index + 1}`}
                    onClick={() => removeRow(index)}
                  >
                    <Trash2 />
                  </Button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {fields.map((field) => (
                    <Input
                      key={field.key}
                      value={row[field.key] ?? ""}
                      onChange={(e) => updateRow(index, field.key, e.target.value)}
                      placeholder={field.placeholder ?? field.label}
                      aria-label={`${title} ${index + 1} — ${field.label}`}
                      className={cn("h-8", field.full && "sm:col-span-2 lg:col-span-3")}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface SectionCardProps {
  title: string;
  hint?: string;
  children: React.ReactNode;
}

function SectionCard({ title, hint, children }: SectionCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {hint && <CardDescription>{hint}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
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

  function exportJson() {
    const blob = new Blob([JSON.stringify(form, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "profile.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function save() {
    setSaving(true);
    setSaved(false);
    setError(null);

    const payload = {
      aboutMe: form.aboutMe || null,
      education: form.education,
      experience: form.experience,
      projects: form.projects,
      skills: form.skills,
      languages: form.languages,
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

      <Tabs defaultValue="intro">
        <TabsList>
          <TabsTrigger value="intro">Intro</TabsTrigger>
          <TabsTrigger value="resume">Resume</TabsTrigger>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="links">Links &amp; style</TabsTrigger>
        </TabsList>

        <TabsContent value="intro" className="flex flex-col gap-4 pt-4">
          <SectionCard title="About me" hint="A short intro — who you are and what you do.">
            <Textarea
              value={form.aboutMe}
              onChange={(e) => update("aboutMe", e.target.value)}
              rows={4}
              placeholder="A short intro — who you are and what you do."
              aria-label="About me"
            />
          </SectionCard>

          <SectionCard title="Skills" hint="One skill per line.">
            <Textarea
              value={form.skills.join("\n")}
              onChange={(e) =>
                update(
                  "skills",
                  e.target.value.split("\n").map((s) => s.trim()).filter(Boolean)
                )
              }
              rows={4}
              placeholder={"Laravel\nPHP\nVue\nMySQL"}
              aria-label="Skills"
            />
          </SectionCard>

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
        </TabsContent>

        <TabsContent value="resume" className="flex flex-col gap-4 pt-4">
          <ListEditor
            title="Education"
            hint="Degrees and diplomas from universities."
            fields={[
              { key: "degree", label: "Degree", placeholder: "B.Sc. Computer Science" },
              { key: "institution", label: "Institution", placeholder: "University of …" },
              { key: "startYear", label: "Start year", placeholder: "2018" },
              { key: "endYear", label: "End year", placeholder: "2023" },
            ]}
            rows={form.education}
            onChange={(rows) => update("education", rows)}
          />

          <ListEditor
            title="Experience"
            hint="Work history, most recent first."
            fields={[
              { key: "title", label: "Title", placeholder: "Senior Developer" },
              { key: "company", label: "Company", placeholder: "Acme" },
              { key: "type", label: "Type", placeholder: "Full-time / Freelance" },
              { key: "location", label: "Location", placeholder: "Remote / Morocco" },
              { key: "workMode", label: "Work mode", placeholder: "On-site / Remote / Hybrid" },
              { key: "startDate", label: "Start", placeholder: "2021-01" },
              { key: "endDate", label: "End", placeholder: "2026-03" },
              { key: "description", label: "Description", placeholder: "What you did", full: true },
            ]}
            rows={form.experience}
            onChange={(rows) => update("experience", rows)}
          />
        </TabsContent>

        <TabsContent value="projects" className="flex flex-col gap-4 pt-4">
          <ListEditor
            title="Projects"
            hint="Notable personal or open-source work."
            fields={[
              { key: "name", label: "Name", placeholder: "Looky" },
              { key: "description", label: "Description", placeholder: "What it does" },
              { key: "url", label: "Link", placeholder: "https://github.com/…", full: true },
            ]}
            rows={form.projects}
            onChange={(rows) => update("projects", rows)}
          />
        </TabsContent>

        <TabsContent value="links" className="flex flex-col gap-4 pt-4">
          <SectionCard title="Links" hint="Where people can find you online.">
            <div className="grid gap-4 sm:grid-cols-3">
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
            </div>
          </SectionCard>

          <SectionCard
            title="Preferred proposal style"
            hint="Free-text notes injected into every AI prompt — e.g. &quot;short and direct&quot; or &quot;start with a relevant project&quot;."
          >
            <Textarea
              value={form.proposalStyle}
              onChange={(e) => update("proposalStyle", e.target.value)}
              rows={3}
              placeholder="Tone, length, and structure preferences for generated proposals."
              aria-label="Preferred proposal style"
            />
          </SectionCard>
        </TabsContent>
      </Tabs>

      <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t bg-background/95 py-3 backdrop-blur">
        {saved && (
          <span className="text-sm text-emerald-600 dark:text-emerald-400">
            Changes saved
          </span>
        )}
        <Button variant="outline" onClick={exportJson}>
          <Download />
          Export JSON
        </Button>
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : saved ? <Check /> : null}
          {saved ? "Saved" : "Save profile"}
        </Button>
      </div>
    </div>
  );
}
