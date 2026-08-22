"use client";

import { useState } from "react";
import { Check, CircleX, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface ThresholdsData {
  upworkKeywordThreshold: number;
  upworkTelegramThreshold: number;
  baaeedKeywordThreshold: number;
  baaeedTelegramThreshold: number;
  wwrKeywordThreshold: number;
  wwrTelegramThreshold: number;
  remotiveKeywordThreshold: number;
  remotiveTelegramThreshold: number;
  remoteokKeywordThreshold: number;
  remoteokTelegramThreshold: number;
  himalayasKeywordThreshold: number;
  himalayasTelegramThreshold: number;
  mostaqlKeywordThreshold: number;
  mostaqlTelegramThreshold: number;
}

interface ThresholdsFormProps {
  initial: ThresholdsData;
}

export function ThresholdsForm({ initial }: ThresholdsFormProps) {
  const [form, setForm] = useState<ThresholdsData>(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof ThresholdsData>(key: K, value: number) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
    setSaved(false);
  }

  async function save() {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Failed to save thresholds");
        return;
      }
      setSaved(true);
    } catch {
      setError("Failed to save thresholds");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <CircleX className="size-4" />
          {error}
        </div>
      )}

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <section className="flex flex-col gap-4 rounded-xl ring-1 ring-foreground/10 p-4">
          <div>
            <h2 className="text-lg font-semibold">Upwork</h2>
            <p className="text-sm text-muted-foreground">
              Gates for Upwork listings — keyword score first, then AI score.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="threshold-upwork-keyword">Keyword threshold</Label>
            <Input
              id="threshold-upwork-keyword"
              type="number"
              min="0"
              max="1000"
              value={form.upworkKeywordThreshold}
              onChange={(e) => update("upworkKeywordThreshold", Number(e.target.value) || 0)}
              className="max-w-32 tabular-nums"
            />
            <p className="text-xs text-muted-foreground">
              Minimum keyword score before a job reaches the AI scan.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="threshold-upwork-notify">Notification threshold</Label>
            <Input
              id="threshold-upwork-notify"
              type="number"
              min="0"
              max="100"
              value={form.upworkTelegramThreshold}
              onChange={(e) => update("upworkTelegramThreshold", Number(e.target.value) || 0)}
              className="max-w-32 tabular-nums"
            />
            <p className="text-xs text-muted-foreground">
              Minimum AI score before a Telegram message is sent.
            </p>
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-xl ring-1 ring-foreground/10 p-4">
          <div><h2 className="text-lg font-semibold">Mostaql</h2><p className="text-sm text-muted-foreground">Gates for Mostaql listings — public HTML scraper.</p></div>
          <div className="grid gap-1.5"><Label htmlFor="threshold-mostaql-keyword">Keyword threshold</Label><Input id="threshold-mostaql-keyword" type="number" min="0" max="1000" value={form.mostaqlKeywordThreshold} onChange={(e) => update("mostaqlKeywordThreshold", Number(e.target.value) || 0)} className="max-w-32 tabular-nums" /><p className="text-xs text-muted-foreground">Minimum keyword score before a job reaches the AI scan.</p></div>
          <div className="grid gap-1.5"><Label htmlFor="threshold-mostaql-notify">Notification threshold</Label><Input id="threshold-mostaql-notify" type="number" min="0" max="100" value={form.mostaqlTelegramThreshold} onChange={(e) => update("mostaqlTelegramThreshold", Number(e.target.value) || 0)} className="max-w-32 tabular-nums" /><p className="text-xs text-muted-foreground">Minimum AI score before a Telegram message is sent.</p></div>
        </section>

        <section className="flex flex-col gap-4 rounded-xl ring-1 ring-foreground/10 p-4">
          <div><h2 className="text-lg font-semibold">Himalayas</h2><p className="text-sm text-muted-foreground">Gates for Himalayas listings — public API source.</p></div>
          <div className="grid gap-1.5"><Label htmlFor="threshold-himalayas-keyword">Keyword threshold</Label><Input id="threshold-himalayas-keyword" type="number" min="0" max="1000" value={form.himalayasKeywordThreshold} onChange={(e) => update("himalayasKeywordThreshold", Number(e.target.value) || 0)} className="max-w-32 tabular-nums" /><p className="text-xs text-muted-foreground">Minimum keyword score before a job reaches the AI scan.</p></div>
          <div className="grid gap-1.5"><Label htmlFor="threshold-himalayas-notify">Notification threshold</Label><Input id="threshold-himalayas-notify" type="number" min="0" max="100" value={form.himalayasTelegramThreshold} onChange={(e) => update("himalayasTelegramThreshold", Number(e.target.value) || 0)} className="max-w-32 tabular-nums" /><p className="text-xs text-muted-foreground">Minimum AI score before a Telegram message is sent.</p></div>
        </section>

        <section className="flex flex-col gap-4 rounded-xl ring-1 ring-foreground/10 p-4">
          <div>
            <h2 className="text-lg font-semibold">Baaeed</h2>
            <p className="text-sm text-muted-foreground">
              Gates for Baaeed listings — no filters, pure keyword score.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="threshold-baaeed-keyword">Keyword threshold</Label>
            <Input
              id="threshold-baaeed-keyword"
              type="number"
              min="0"
              max="1000"
              value={form.baaeedKeywordThreshold}
              onChange={(e) => update("baaeedKeywordThreshold", Number(e.target.value) || 0)}
              className="max-w-32 tabular-nums"
            />
            <p className="text-xs text-muted-foreground">
              Minimum keyword score before a job reaches the AI scan.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="threshold-baaeed-notify">Notification threshold</Label>
            <Input
              id="threshold-baaeed-notify"
              type="number"
              min="0"
              max="100"
              value={form.baaeedTelegramThreshold}
              onChange={(e) => update("baaeedTelegramThreshold", Number(e.target.value) || 0)}
              className="max-w-32 tabular-nums"
            />
            <p className="text-xs text-muted-foreground">
              Minimum AI score before a Telegram message is sent.
            </p>
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-xl ring-1 ring-foreground/10 p-4">
          <div>
            <h2 className="text-lg font-semibold">We Work Remotely</h2>
            <p className="text-sm text-muted-foreground">
              Gates for WWR listings — no filters, pure keyword score.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="threshold-wwr-keyword">Keyword threshold</Label>
            <Input
              id="threshold-wwr-keyword"
              type="number"
              min="0"
              max="1000"
              value={form.wwrKeywordThreshold}
              onChange={(e) => update("wwrKeywordThreshold", Number(e.target.value) || 0)}
              className="max-w-32 tabular-nums"
            />
            <p className="text-xs text-muted-foreground">
              Minimum keyword score before a job reaches the AI scan.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="threshold-wwr-notify">Notification threshold</Label>
            <Input
              id="threshold-wwr-notify"
              type="number"
              min="0"
              max="100"
              value={form.wwrTelegramThreshold}
              onChange={(e) => update("wwrTelegramThreshold", Number(e.target.value) || 0)}
              className="max-w-32 tabular-nums"
            />
            <p className="text-xs text-muted-foreground">
              Minimum AI score before a Telegram message is sent.
            </p>
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-xl ring-1 ring-foreground/10 p-4">
          <div>
            <h2 className="text-lg font-semibold">Remotive</h2>
            <p className="text-sm text-muted-foreground">
              Gates for Remotive listings — API source, pure keyword score.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="threshold-remotive-keyword">Keyword threshold</Label>
            <Input
              id="threshold-remotive-keyword"
              type="number"
              min="0"
              max="1000"
              value={form.remotiveKeywordThreshold}
              onChange={(e) => update("remotiveKeywordThreshold", Number(e.target.value) || 0)}
              className="max-w-32 tabular-nums"
            />
            <p className="text-xs text-muted-foreground">
              Minimum keyword score before a job reaches the AI scan.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="threshold-remotive-notify">Notification threshold</Label>
            <Input
              id="threshold-remotive-notify"
              type="number"
              min="0"
              max="100"
              value={form.remotiveTelegramThreshold}
              onChange={(e) => update("remotiveTelegramThreshold", Number(e.target.value) || 0)}
              className="max-w-32 tabular-nums"
            />
            <p className="text-xs text-muted-foreground">
              Minimum AI score before a Telegram message is sent.
            </p>
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-xl ring-1 ring-foreground/10 p-4">
          <div>
            <h2 className="text-lg font-semibold">Remote OK</h2>
            <p className="text-sm text-muted-foreground">
              Gates for Remote OK listings — API source, pure keyword score.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="threshold-remoteok-keyword">Keyword threshold</Label>
            <Input
              id="threshold-remoteok-keyword"
              type="number"
              min="0"
              max="1000"
              value={form.remoteokKeywordThreshold}
              onChange={(e) => update("remoteokKeywordThreshold", Number(e.target.value) || 0)}
              className="max-w-32 tabular-nums"
            />
            <p className="text-xs text-muted-foreground">
              Minimum keyword score before a job reaches the AI scan.
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="threshold-remoteok-notify">Notification threshold</Label>
            <Input
              id="threshold-remoteok-notify"
              type="number"
              min="0"
              max="100"
              value={form.remoteokTelegramThreshold}
              onChange={(e) => update("remoteokTelegramThreshold", Number(e.target.value) || 0)}
              className="max-w-32 tabular-nums"
            />
            <p className="text-xs text-muted-foreground">
              Minimum AI score before a Telegram message is sent.
            </p>
          </div>
        </section>
      </div>

      <div>
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : saved ? <Check /> : null}
          {saved ? "Saved" : "Save thresholds"}
        </Button>
      </div>
    </div>
  );
}
