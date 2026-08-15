"use client";

import { useState } from "react";
import { Check, CircleX, Loader2, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PlatformSlug } from "@/lib/platforms/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface ScoringRuleRow {
  id: string;
  keyword: string;
  weight: number;
  enabled: boolean;
}

interface EditorRow {
  id: string | null; // null = not yet saved
  keyword: string;
  weight: number;
  enabled: boolean;
  dirty: boolean;
}

interface ScoringManagerProps {
  platform: PlatformSlug;
  rules: ScoringRuleRow[];
  keywordThreshold: number;
}

const emptyDraft = (): EditorRow => ({
  id: null,
  keyword: "",
  weight: 0,
  enabled: true,
  dirty: true,
});

export function ScoringManager({ platform, rules: initialRules, keywordThreshold }: ScoringManagerProps) {
  const [rows, setRows] = useState<EditorRow[]>(() =>
    initialRules.map((r) => ({ ...r, dirty: false }))
  );
  const [threshold, setThreshold] = useState(keywordThreshold);
  const [thresholdSaving, setThresholdSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const platformLabel = platform === "upwork" ? "Upwork" : "Baaeed";

  function updateRow(index: number, patch: Partial<EditorRow>) {
    setRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, ...patch, dirty: true } : row))
    );
    setError(null);
  }

  async function saveRow(index: number) {
    const row = rows[index];
    const keyword = row.keyword.trim();
    if (!keyword) {
      setError("Keyword is required");
      return;
    }

    const isNew = row.id === null;
    setSavingId(isNew ? "__new__" : row.id);
    setError(null);

    const payload = { keyword, weight: row.weight, enabled: row.enabled, platform };

    try {
      const res = isNew
        ? await fetch("/api/scoring", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch(`/api/scoring/${row.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Failed to save rule");
        return;
      }

      const saved = await res.json();
      setRows((prev) =>
        prev.map((r, i) =>
          i === index
            ? { id: saved.id, keyword: saved.keyword, weight: saved.weight, enabled: saved.enabled, dirty: false }
            : r
        )
      );
    } catch {
      setError("Failed to save rule");
    } finally {
      setSavingId(null);
    }
  }

  async function saveThreshold() {
    setThresholdSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [`${platform}KeywordThreshold`]: threshold }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Failed to save threshold");
      }
    } catch {
      setError("Failed to save threshold");
    } finally {
      setThresholdSaving(false);
    }
  }

  function addRule() {
    setRows((prev) => [...prev, emptyDraft()]);
    setError(null);
  }

  async function deleteRow(index: number) {
    const row = rows[index];
    if (row.id === null) {
      setRows((prev) => prev.filter((_, i) => i !== index));
      setConfirmDeleteId(null);
      return;
    }

    setError(null);
    const res = await fetch(`/api/scoring/${row.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "Failed to delete rule");
    } else {
      setRows((prev) => prev.filter((_, i) => i !== index));
    }
    setConfirmDeleteId(null);
  }

  const enabledCount = rows.filter((r) => r.enabled).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{platformLabel}</span> keywords are
            matched against each new job&apos;s title + description. Positive weights boost a
            job, negative weights penalize it — the score can&apos;t go below 0.
          </p>
          <p className="text-sm text-muted-foreground">
            Jobs scoring below the keyword threshold are stored as{" "}
            <Badge variant="secondary" className="mx-0.5 align-middle">
              Ignored
            </Badge>
            and hidden from default views. Changes apply to newly ingested jobs only.
          </p>
          <div className="mt-1 flex items-center gap-2">
            <Label htmlFor={`keyword-threshold-${platform}`} className="whitespace-nowrap text-xs">
              Keyword threshold
            </Label>
            <Input
              id={`keyword-threshold-${platform}`}
              type="number"
              min="0"
              max="1000"
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value) || 0)}
              className="max-w-28"
            />
            {threshold !== keywordThreshold && (
              <Button
                size="sm"
                variant="outline"
                onClick={saveThreshold}
                disabled={thresholdSaving}
              >
                {thresholdSaving ? <Loader2 className="animate-spin" /> : <Check />}
                Save
              </Button>
            )}
          </div>
        </div>
        <Button onClick={addRule}>
          <Plus />
          Add rule
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <CircleX className="size-4" />
          {error}
        </div>
      )}

      <div className="rounded-xl ring-1 ring-foreground/10">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Keyword</TableHead>
              <TableHead className="w-32">Weight</TableHead>
              <TableHead className="w-24">Enabled</TableHead>
              <TableHead className="w-24 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="h-20 text-center text-muted-foreground">
                  No rules yet — add your first keyword.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row, index) => (
                <TableRow key={row.id ?? `draft-${index}`}>
                  <TableCell>
                    <Input
                      value={row.keyword}
                      onChange={(e) => updateRow(index, { keyword: e.target.value })}
                      placeholder="e.g. Laravel"
                      className="max-w-64"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      value={row.weight}
                      onChange={(e) => updateRow(index, { weight: Number(e.target.value) || 0 })}
                      className={cn(
                        "max-w-28 tabular-nums",
                        row.weight > 0 && "text-emerald-600 dark:text-emerald-400",
                        row.weight < 0 && "text-red-600 dark:text-red-400"
                      )}
                    />
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={row.enabled}
                      onCheckedChange={(v) => updateRow(index, { enabled: v })}
                      aria-label={`Enable ${row.keyword || "rule"}`}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      {row.dirty && (
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => saveRow(index)}
                          disabled={savingId !== null}
                        >
                          {savingId === (row.id ?? "__new__") ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <Check />
                          )}
                          Save
                        </Button>
                      )}
                      {confirmDeleteId === (row.id ?? `draft-${index}`) ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => deleteRow(index)}
                        >
                          Confirm
                        </Button>
                      ) : (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Delete rule"
                          onClick={() => setConfirmDeleteId(row.id ?? `draft-${index}`)}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <p className="text-sm text-muted-foreground">
        {enabledCount} of {rows.length} rule{rows.length === 1 ? "" : "s"} enabled — only enabled
        rules affect the keyword score.
      </p>
    </div>
  );
}
