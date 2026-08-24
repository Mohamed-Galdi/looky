"use client";

import { useState } from "react";
import { Check, CircleX, Loader2, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface ProposalModelRow {
  id: string;
  model: string;
  enabled: boolean;
}

// Settings → Proposal Models: manage the free OpenRouter models offered in the
// job page's model picker. Add new slugs, toggle or remove existing ones.
export function ProposalModelsManager({ initial }: { initial: ProposalModelRow[] }) {
  const [models, setModels] = useState(initial);
  const [newModel, setNewModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    const model = newModel.trim();
    if (!model) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/settings/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? "Failed to add model");
        return;
      }
      setModels((prev) => [...prev, data.model]);
      setNewModel("");
    } catch {
      setError("Failed to add model");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(id: string, enabled: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/settings/models", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, enabled }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Failed to update model");
        return;
      }
      setModels((prev) => prev.map((m) => (m.id === id ? { ...m, enabled } : m)));
      setSaved(true);
    } catch {
      setError("Failed to update model");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/settings/models?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Failed to remove model");
        return;
      }
      setModels((prev) => prev.filter((m) => m.id !== id));
    } catch {
      setError("Failed to remove model");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t pt-6">
      <div>
        <p className="text-sm font-medium">Proposal Models</p>
        <p className="text-sm text-muted-foreground">
          Free OpenRouter models offered when generating a proposal from a job page. Disabled ones stay
          in the list but are hidden from the picker.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <CircleX className="size-4" />
          {error}
        </div>
      )}

      <ul className="flex flex-col gap-2">
        {models.map((m) => (
          <li
            key={m.id}
            className="flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 text-sm"
          >
            <span className="font-mono">{m.model}</span>
            {m.enabled ? (
              <Badge variant="secondary">enabled</Badge>
            ) : (
              <Badge variant="outline">disabled</Badge>
            )}
            <span className="ml-auto flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => toggle(m.id, !m.enabled)}
              >
                {m.enabled ? "Disable" : "Enable"}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Remove ${m.model}`}
                disabled={busy}
                onClick={() => remove(m.id)}
              >
                <Trash2 />
              </Button>
            </span>
          </li>
        ))}
        {models.length === 0 && (
          <li className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
            No models yet — add one below.
          </li>
        )}
      </ul>

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="proposal-model-input">Add a free model</Label>
          <Input
            id="proposal-model-input"
            value={newModel}
            onChange={(e) => {
              setNewModel(e.target.value);
              setSaved(false);
            }}
            placeholder="meta-llama/llama-3.3-70b-instruct:free"
            className="w-80 font-mono text-xs"
            autoComplete="off"
          />
        </div>
        <Button type="submit" disabled={busy || !newModel.trim()}>
          {busy ? <Loader2 className="animate-spin" /> : saved ? <Check /> : <Plus />}
          Add model
        </Button>
      </form>
    </div>
  );
}
