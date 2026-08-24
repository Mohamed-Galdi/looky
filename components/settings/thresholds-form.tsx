"use client";

import { useState } from "react";
import { Check, CircleX, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface ThresholdsData {
  baaeedThreshold: number;
  wwrThreshold: number;
  remotiveThreshold: number;
  remoteokThreshold: number;
  himalayasThreshold: number;
  mostaqlThreshold: number;
}

interface ThresholdsFormProps {
  initial: ThresholdsData;
}

const PLATFORM_CARDS: {
  key: keyof ThresholdsData;
  name: string;
  source: string;
}[] = [
  { key: "mostaqlThreshold", name: "Mostaql", source: "public HTML scraper" },
  { key: "himalayasThreshold", name: "Himalayas", source: "public API source" },
  { key: "baaeedThreshold", name: "Baaeed", source: "RSS feed" },
  { key: "wwrThreshold", name: "We Work Remotely", source: "RSS feed" },
  { key: "remotiveThreshold", name: "Remotive", source: "API source" },
  { key: "remoteokThreshold", name: "Remote OK", source: "API source" },
];

// Pipeline v2 has one notify threshold per platform: a newly stored job whose
// keyword score reaches it pings Telegram; below it the job is stored IGNORED.
export function ThresholdsForm({ initial }: ThresholdsFormProps) {
  const [form, setForm] = useState<ThresholdsData>(initial);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update(key: keyof ThresholdsData, value: number) {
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
        {PLATFORM_CARDS.map((card) => (
          <section
            key={card.key}
            className="flex flex-col gap-4 rounded-xl p-4 ring-1 ring-foreground/10"
          >
            <div>
              <h2 className="text-lg font-semibold">{card.name}</h2>
              <p className="text-sm text-muted-foreground">Notify threshold for {card.name} listings — {card.source}.</p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`threshold-${card.key}`}>Notify threshold</Label>
              <Input
                id={`threshold-${card.key}`}
                type="number"
                min="0"
                max="1000"
                value={form[card.key]}
                onChange={(e) => update(card.key, Number(e.target.value) || 0)}
                className="max-w-32 tabular-nums"
              />
              <p className="text-xs text-muted-foreground">
                New jobs scoring at least this much ping Telegram; lower scores are stored as Ignored.
              </p>
            </div>
          </section>
        ))}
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
