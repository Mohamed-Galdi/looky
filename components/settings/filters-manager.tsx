"use client";

import { useState } from "react";
import { Check, CircleX, Loader2 } from "lucide-react";
import type { PlatformSlug } from "@/lib/platforms/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface UpworkFiltersForm {
  keywords: string;
  excludedKeywords: string;
  keywordsMode: "any" | "all";
  jobType: string;
  minBudget: number;
  skills: string;
  minClientRating: number;
  paymentVerifiedOnly: boolean;
  excludeCommissionOnly: boolean;
}

export interface BaaeedFiltersForm {
  keywords: string;
  excludedKeywords: string;
  keywordsMode: "any" | "all";
}

type FiltersForm = UpworkFiltersForm | BaaeedFiltersForm;

interface FiltersManagerProps {
  platform: PlatformSlug;
  initial: FiltersForm;
}

const sectionLabel = "text-sm font-medium";

export function FiltersManager({ platform, initial }: FiltersManagerProps) {
  const [form, setForm] = useState<FiltersForm>(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isUpwork = platform === "upwork";

  function update(key: string, value: boolean | number | string) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
  }

  async function save() {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [`${platform}Filters`]: form }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Failed to save filters");
        return;
      }
      setSaved(true);
    } catch {
      setError("Failed to save filters");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <CircleX className="size-4" />
          {error}
        </div>
      )}

      <section className="flex flex-col gap-3">
        <div>
          <p className={sectionLabel}>Keywords</p>
          <p className="text-xs text-muted-foreground">
            {isUpwork
              ? "Comma-separated. Also sent to the Upwork API as the search query; results are re-checked against these keywords after fetching."
              : "Comma-separated. A Baaeed job must match at least one (or all, depending on mode) to be eligible."}
          </p>
        </div>
        <Textarea
          value={form.keywords}
          onChange={(e) => update("keywords", e.target.value)}
          rows={3}
          placeholder="e.g. React, TypeScript, Node.js"
        />
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <p className={sectionLabel}>Excluded keywords</p>
          <p className="text-xs text-muted-foreground">
            Jobs containing any of these are filtered out regardless of score.
          </p>
        </div>
        <Textarea
          value={form.excludedKeywords}
          onChange={(e) => update("excludedKeywords", e.target.value)}
          rows={2}
          placeholder="e.g. WordPress, scraping"
        />
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="filters-mode">Match mode</Label>
          <Select
            value={form.keywordsMode}
            onValueChange={(v) => update("keywordsMode", v as "any" | "all")}
          >
            <SelectTrigger id="filters-mode" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Any keyword</SelectItem>
              <SelectItem value="all">All keywords</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {isUpwork && (
          <div className="grid gap-1.5">
            <Label htmlFor="filters-job-type">Job type</Label>
            <Select
              value={(form as UpworkFiltersForm).jobType}
              onValueChange={(v) => update("jobType", v)}
            >
              <SelectTrigger id="filters-job-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Any</SelectItem>
                <SelectItem value="hourly">Hourly</SelectItem>
                <SelectItem value="fixed">Fixed-price</SelectItem>
                <SelectItem value="commission">Commission</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </section>

      {isUpwork && (
        <>
          <section className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="filters-min-budget">Minimum budget ($)</Label>
              <Input
                id="filters-min-budget"
                type="number"
                min="0"
                value={(form as UpworkFiltersForm).minBudget}
                onChange={(e) => update("minBudget", Number(e.target.value) || 0)}
              />
              <p className="text-xs text-muted-foreground">0 = no minimum.</p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="filters-min-rating">Minimum client rating</Label>
              <Input
                id="filters-min-rating"
                type="number"
                min="0"
                step="0.1"
                max="5"
                value={(form as UpworkFiltersForm).minClientRating}
                onChange={(e) => update("minClientRating", Number(e.target.value) || 0)}
              />
              <p className="text-xs text-muted-foreground">0 = any rating.</p>
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <div>
              <p className={sectionLabel}>Required skills</p>
              <p className="text-xs text-muted-foreground">
                Comma-separated. Only jobs listing at least one of these skills pass (jobs with no
                skill list are kept).
              </p>
            </div>
            <Textarea
              value={(form as UpworkFiltersForm).skills}
              onChange={(e) => update("skills", e.target.value)}
              rows={2}
              placeholder="e.g. React, PostgreSQL, Docker"
            />
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className={sectionLabel}>Payment verified clients only</p>
                <p className="text-xs text-muted-foreground">
                  Drop jobs where the client is explicitly marked as not payment-verified.
                </p>
              </div>
              <Switch
                checked={(form as UpworkFiltersForm).paymentVerifiedOnly}
                onCheckedChange={(v) => update("paymentVerifiedOnly", v)}
                aria-label="Payment verified only"
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className={sectionLabel}>Exclude commission-only jobs</p>
                <p className="text-xs text-muted-foreground">
                  Drop jobs paying purely on commission (no base rate). On by default.
                </p>
              </div>
              <Switch
                checked={(form as UpworkFiltersForm).excludeCommissionOnly}
                onCheckedChange={(v) => update("excludeCommissionOnly", v)}
                aria-label="Exclude commission-only jobs"
              />
            </div>
          </section>
        </>
      )}

      <div>
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : saved ? <Check /> : null}
          {saved ? "Saved" : "Save filters"}
        </Button>
      </div>
    </div>
  );
}
