"use client";

import { useState } from "react";
import { Check, CircleX, Loader2, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface AiSettingsData {
  aiModel: string;
  aiFallbackModel: string;
  aiTemperature: number;
  aiMaxTokens: number;
  systemPrompt: string;
  proposalPrompt: string;
  summaryPrompt: string;
  keywordThreshold: number;
  openRouterApiKeyConfigured: boolean;
}

interface TestResult {
  ok: boolean;
  model?: string;
  latencyMs?: number;
  parsed?: { ai_score: number; summary: string; reasoning: string; proposal: string };
  raw?: string;
  error?: string;
}

interface AiSettingsFormProps {
  initial: AiSettingsData;
}

const sectionLabel = "text-sm font-medium";

export function AiSettingsForm({ initial }: AiSettingsFormProps) {
  const [form, setForm] = useState<AiSettingsData>(initial);
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sample, setSample] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  function update<K extends keyof AiSettingsData>(key: K, value: AiSettingsData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
  }

  async function save() {
    setSaving(true);
    setSaved(false);
    setError(null);

    const payload = {
      openRouterApiKey: apiKey.trim() || undefined,
      aiModel: form.aiModel,
      aiFallbackModel: form.aiFallbackModel,
      aiTemperature: form.aiTemperature,
      aiMaxTokens: form.aiMaxTokens,
      systemPrompt: form.systemPrompt,
      proposalPrompt: form.proposalPrompt,
      summaryPrompt: form.summaryPrompt,
      keywordThreshold: form.keywordThreshold,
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
      setApiKey("");
      setSaved(true);
      const data = await res.json();
      setForm((prev) => ({
        ...prev,
        openRouterApiKeyConfigured: data.settings?.openRouterApiKeyConfigured ?? prev.openRouterApiKeyConfigured,
      }));
    } catch {
      setError("Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  async function runTest() {
    if (!sample.trim()) {
      setError("Paste a sample job description first.");
      return;
    }
    setTesting(true);
    setTestResult(null);
    setError(null);
    try {
      const res = await fetch("/api/settings/test-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sampleDescription: sample }),
      });
      setTestResult(await res.json());
    } catch {
      setTestResult({ ok: false, error: "Request failed" });
    } finally {
      setTesting(false);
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

      <section className="flex flex-col gap-3">
        <div>
          <p className={sectionLabel}>OpenRouter API key</p>
          <p className="text-xs text-muted-foreground">
            Leave blank to keep the current key. Set via the{" "}
            <code className="rounded bg-muted px-1">OPENROUTER_API_KEY</code> env var instead if you prefer.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={form.openRouterApiKeyConfigured ? "Configured — leave blank to keep" : "sk-or-..."}
            autoComplete="off"
            className="max-w-md"
          />
          {form.openRouterApiKeyConfigured && (
            <Badge variant="secondary">Configured</Badge>
          )}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="ai-model">Model</Label>
          <Input
            id="ai-model"
            value={form.aiModel}
            onChange={(e) => update("aiModel", e.target.value)}
            placeholder="deepseek/deepseek-r1:free"
          />
          <p className="text-xs text-muted-foreground">
            Confirm which models carry the <code className="rounded bg-muted px-1">:free</code> suffix — the roster rotates.
          </p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ai-fallback-model">Fallback model</Label>
          <Input
            id="ai-fallback-model"
            value={form.aiFallbackModel}
            onChange={(e) => update("aiFallbackModel", e.target.value)}
            placeholder="meta-llama/llama-3.3-70b-instruct:free"
          />
          <p className="text-xs text-muted-foreground">
            Used once if the primary model fails or returns unparseable output. Empty disables the retry.
          </p>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor="ai-temperature">Temperature</Label>
          <Input
            id="ai-temperature"
            type="number"
            step="0.1"
            min="0"
            max="2"
            value={form.aiTemperature}
            onChange={(e) => update("aiTemperature", Number(e.target.value))}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ai-max-tokens">Max tokens</Label>
          <Input
            id="ai-max-tokens"
            type="number"
            min="100"
            max="8000"
            value={form.aiMaxTokens}
            onChange={(e) => update("aiMaxTokens", Number(e.target.value))}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="keyword-threshold">Keyword threshold</Label>
          <Input
            id="keyword-threshold"
            type="number"
            min="0"
            max="1000"
            value={form.keywordThreshold}
            onChange={(e) => update("keywordThreshold", Number(e.target.value))}
          />
          <p className="text-xs text-muted-foreground">
            Minimum keyword score before a job triggers an AI call.
          </p>
        </div>
      </section>

      <section className="grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="system-prompt">System prompt</Label>
          <Textarea
            id="system-prompt"
            value={form.systemPrompt}
            onChange={(e) => update("systemPrompt", e.target.value)}
            rows={10}
            className="font-mono text-xs"
            placeholder="Leave blank to use the default template"
          />
          <p className="text-xs text-muted-foreground">
            Supports <code className="rounded bg-muted px-1">{"{{profile}}"}</code>,{" "}
            <code className="rounded bg-muted px-1">{"{{recentProposals}}"}</code>,{" "}
            <code className="rounded bg-muted px-1">{"{{feedPromptOverride}}"}</code>,{" "}
            <code className="rounded bg-muted px-1">{"{{summaryInstructions}}"}</code>,{" "}
            <code className="rounded bg-muted px-1">{"{{proposalInstructions}}"}</code> placeholders. Blank = the default from the spec.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="summary-prompt">Summary instructions</Label>
            <Textarea
              id="summary-prompt"
              value={form.summaryPrompt}
              onChange={(e) => update("summaryPrompt", e.target.value)}
              rows={3}
              placeholder="Overrides just the summary instruction"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="proposal-prompt">Proposal instructions</Label>
            <Textarea
              id="proposal-prompt"
              value={form.proposalPrompt}
              onChange={(e) => update("proposalPrompt", e.target.value)}
              rows={3}
              placeholder="Overrides just the proposal instruction"
            />
          </div>
        </div>
      </section>

      <div className="flex items-center gap-2">
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : saved ? <Check /> : null}
          {saved ? "Saved" : "Save settings"}
        </Button>
      </div>

      <div className="border-t pt-6">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-muted-foreground" />
          <p className={sectionLabel}>Test Prompt</p>
        </div>
        <p className="text-sm text-muted-foreground">
          Run the current prompts against a pasted sample job description and inspect the raw parsed
          JSON — nothing is saved. The fastest feedback loop for prompt iteration.
        </p>
        <div className="mt-3 flex flex-col gap-2">
          <Textarea
            value={sample}
            onChange={(e) => setSample(e.target.value)}
            rows={5}
            placeholder="Paste a sample job description here…"
          />
          <div>
            <Button onClick={runTest} disabled={testing || !sample.trim()}>
              {testing ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {testing ? "Running…" : "Run test"}
            </Button>
          </div>
        </div>

        {testResult && (
          <div className="mt-4 flex flex-col gap-3">
            {testResult.ok && testResult.parsed ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <Badge variant="secondary">{testResult.model}</Badge>
                  <span>{testResult.latencyMs ?? 0}ms</span>
                  <span>AI score: {testResult.parsed.ai_score}</span>
                </div>
                <div className="rounded-lg border bg-muted/40 p-4">
                  <pre className="whitespace-pre-wrap font-mono text-xs text-foreground">
                    {JSON.stringify(testResult.parsed, null, 2)}
                  </pre>
                </div>
              </>
            ) : (
              <div className="flex items-start gap-2 text-sm text-destructive">
                <CircleX className="mt-0.5 size-4 shrink-0" />
                <span>{testResult.error ?? "Test failed"}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
