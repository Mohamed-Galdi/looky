"use client";

import { useState } from "react";
import { Check, CircleX, HardDriveDownload, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface GeneralSettingsData {
  timezone: string;
  maxJobsPerCheck: number;
  historyRetentionDays: number | null;
  darkMode: boolean;
}

interface GeneralSettingsFormProps {
  initial: GeneralSettingsData;
}

const TIMEZONES = [
  "Africa/Casablanca",
  "Africa/Algiers",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "America/Chicago",
  "America/Los_Angeles",
  "America/New_York",
  "America/Sao_Paulo",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Riyadh",
  "Asia/Shanghai",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Europe/Berlin",
  "Europe/London",
  "Europe/Madrid",
  "Europe/Paris",
  "UTC",
];

interface MaintenanceResult {
  ok: boolean;
  retentionDays?: number | null;
  archived?: number;
  error?: string;
}

export function GeneralSettingsForm({ initial }: GeneralSettingsFormProps) {
  const [form, setForm] = useState<GeneralSettingsData>(initial);
  const [retentionInput, setRetentionInput] = useState(
    initial.historyRetentionDays === null ? "" : String(initial.historyRetentionDays)
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [maintaining, setMaintaining] = useState(false);
  const [maintenanceResult, setMaintenanceResult] = useState<MaintenanceResult | null>(null);

  function update<K extends keyof GeneralSettingsData>(key: K, value: GeneralSettingsData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
  }

  async function save() {
    setSaving(true);
    setSaved(false);
    setError(null);

    const payload = {
      timezone: form.timezone,
      maxJobsPerCheck: form.maxJobsPerCheck,
      historyRetentionDays: retentionInput === "" ? null : Number(retentionInput),
    };

    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Failed to save settings");
        return;
      }
      setSaved(true);
    } catch {
      setError("Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  // Dark mode applies instantly — flip the class in the DOM and persist the
  // setting immediately, matching the sidebar toggle.
  async function toggleDarkMode(next: boolean) {
    update("darkMode", next);
    document.documentElement.classList.toggle("dark", next);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ darkMode: next }),
      });
    } catch {
      // Non-fatal — the class still flips for this session.
    }
  }

  async function runMaintenance() {
    setMaintaining(true);
    setMaintenanceResult(null);
    setError(null);
    try {
      const res = await fetch("/api/maintenance/archive", { method: "POST" });
      const data = await res.json().catch(() => null);
      setMaintenanceResult(data);
    } catch {
      setMaintenanceResult({ ok: false, error: "Request failed" });
    } finally {
      setMaintaining(false);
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
          <Label htmlFor="general-timezone">Timezone</Label>
          <Select value={form.timezone} onValueChange={(v) => update("timezone", v)}>
            <SelectTrigger id="general-timezone" className="w-full">
              <SelectValue placeholder="Select a timezone" />
            </SelectTrigger>
            <SelectContent>
              {TIMEZONES.map((tz) => (
                <SelectItem key={tz} value={tz}>
                  {tz}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Used to render dates in the jobs table and dashboard.
          </p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="general-max-jobs">Maximum jobs per check</Label>
          <Input
            id="general-max-jobs"
            type="number"
            min="1"
            max="1000"
            value={form.maxJobsPerCheck}
            onChange={(e) => update("maxJobsPerCheck", Number(e.target.value) || 1)}
          />
          <p className="text-xs text-muted-foreground">
            Safety cap on AI calls in a single check run, protecting your daily OpenRouter quota.
          </p>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="general-retention">History retention (days)</Label>
          <Input
            id="general-retention"
            type="number"
            min="1"
            value={retentionInput}
            onChange={(e) => setRetentionInput(e.target.value)}
            placeholder="Keep forever"
          />
          <p className="text-xs text-muted-foreground">
            Jobs not seen in the feed for this long get moved to{" "}
            <Badge variant="secondary" className="mx-0.5 align-middle">Archived</Badge> by
            maintenance. Empty = keep forever.
          </p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="general-dark-mode">Dark mode</Label>
          <div className="flex items-center gap-2">
            <Switch
              id="general-dark-mode"
              checked={form.darkMode}
              onCheckedChange={toggleDarkMode}
            />
            <span className="text-sm text-muted-foreground">
              {form.darkMode ? "Dark" : "Light"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">Applies instantly and is saved automatically.</p>
        </div>
      </section>

      <section className="rounded-lg border bg-muted/30 px-4 py-3">
        <p className="text-sm font-medium">Check frequency</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Checks are triggered by a GitHub Actions workflow that calls{" "}
          <code className="rounded bg-muted px-1">POST /api/cron/check</code> every 10 minutes —
          the same endpoint you can trigger manually. This setting is informational; the actual
          cadence lives in the workflow file, not here.
        </p>
      </section>

      <div>
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : saved ? <Check /> : null}
          {saved ? "Saved" : "Save settings"}
        </Button>
      </div>

      <section className="border-t pt-6">
        <div className="flex items-center gap-2">
          <HardDriveDownload className="size-4 text-muted-foreground" />
          <p className="text-sm font-medium">Database maintenance</p>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Run the history retention job now: jobs older than the retention window move to{" "}
          <Badge variant="secondary" className="mx-0.5 align-middle">Archived</Badge> (nothing is
          deleted). No-op if retention is not set.
        </p>
        <div className="mt-3">
          <Button variant="outline" onClick={runMaintenance} disabled={maintaining}>
            {maintaining ? <Loader2 className="animate-spin" /> : <HardDriveDownload />}
            {maintaining ? "Running…" : "Run maintenance"}
          </Button>
        </div>

        {maintenanceResult && (
          <div
            className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
              maintenanceResult.ok
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
                : "border-destructive/30 bg-destructive/10 text-destructive"
            }`}
          >
            {maintenanceResult.ok ? (
              <>
                <Check className="mt-0.5 size-4 shrink-0" />
                {maintenanceResult.retentionDays
                  ? `Archived ${maintenanceResult.archived} job${
                      (maintenanceResult.archived ?? 0) === 1 ? "" : "s"
                    } older than ${maintenanceResult.retentionDays} days.`
                  : "No retention window set — nothing to archive."}
              </>
            ) : (
              <>
                <CircleX className="mt-0.5 size-4 shrink-0" />
                {maintenanceResult.error ?? "Maintenance failed"}
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
