"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, Check, CircleX, Copy, Loader2, Save, Send, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface ProposalMessageView {
  id: string;
  role: string;
  content: string;
  model: string | null;
  success: boolean | null;
  errorMessage: string | null;
  createdAt: string;
}

interface ProposalPanelProps {
  platform: string;
  jobId: string;
  status: string;
  proposal: string | null;
  models: { id: string; model: string }[];
  messages: ProposalMessageView[];
}

// On-demand proposal generation (pipeline v2): pick a free model, optionally
// add custom instructions, generate — then refine by replying. The accepted
// answer becomes the editable draft below.
export function ProposalPanel({ platform, jobId, status, proposal, models, messages }: ProposalPanelProps) {
  const router = useRouter();
  const [draft, setDraft] = useState(proposal ?? "");
  const [message, setMessage] = useState("");
  const [model, setModel] = useState(models[0]?.model ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (proposal !== null) setDraft(proposal);
  }, [proposal]);

  async function act(action: string, options: { method: string; body?: unknown; path?: string }) {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch(`/api/jobs/${platform}/${jobId}${options.path ?? ""}`, {
        method: options.method,
        headers: { "Content-Type": "application/json" },
        ...(options.body ? { body: JSON.stringify(options.body) } : {}),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        // The proposal route nests its error inside result.error.
        setError(data?.result?.error ?? data?.error ?? `Failed to ${action}`);
        return false;
      }
      return true;
    } catch {
      setError(`Failed to ${action}`);
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function generate() {
    setMessage("");
    const ok = await act("generate", {
      method: "POST",
      path: "/proposal",
      body: { message, model },
    });
    if (ok) router.refresh();
  }

  async function markApplied() {
    const ok = await act("mark applied", { method: "PATCH", body: { status: "APPLIED" } });
    if (ok) router.refresh();
  }

  async function markIgnored() {
    const ok = await act("mark ignored", { method: "PATCH", body: { status: "IGNORED" } });
    if (ok) router.refresh();
  }

  async function saveDraft() {
    const ok = await act("save draft", { method: "PATCH", body: { proposal: draft } });
    if (ok) router.refresh();
  }

  const hasThread = messages.length > 0;
  const draftChanged = draft !== (proposal ?? "");

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <CircleX className="size-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="flex flex-col gap-2 rounded-xl border p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="proposal-model">Free model</Label>
            <Select value={model} onValueChange={setModel}>
              <SelectTrigger id="proposal-model" className="w-72" disabled={busy !== null}>
                <SelectValue placeholder={models.length ? "Pick a model" : "No models configured"} />
              </SelectTrigger>
              <SelectContent>
                {models.map((m) => (
                  <SelectItem key={m.id} value={m.model}>
                    {m.model}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {models.length === 0 && (
              <p className="text-xs text-muted-foreground">Add free models in Settings → Proposal Models.</p>
            )}
          </div>
          <Button onClick={generate} disabled={busy !== null || models.length === 0}>
            {busy === "generate" ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {hasThread ? "Regenerate" : "Generate Proposal"}
          </Button>
        </div>

        {!hasThread && (
          <div className="grid gap-1.5 pt-1">
            <Label htmlFor="proposal-message">Custom instructions (optional)</Label>
            <Textarea
              id="proposal-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              dir="auto"
              placeholder="Anything specific to emphasise for this application…"
              className="text-sm"
              disabled={busy !== null}
            />
          </div>
        )}

        {hasThread && (
          <>
            <div className="flex flex-col gap-2 pt-1">
              <p className="text-sm font-medium">Generation history</p>
              <ol className="flex flex-col gap-2">
                {messages.map((m) => (
                  <li key={m.id} className={m.role === "user" ? "self-end max-w-[85%]" : "self-start w-full max-w-[95%]"}>
                    <div
                      className={
                        m.role === "user"
                          ? "rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground whitespace-pre-wrap break-words [unicode-bidi:plaintext]"
                          : m.success
                            ? "rounded-lg border bg-muted/40 px-3 py-2 text-sm whitespace-pre-wrap break-words [unicode-bidi:plaintext]"
                            : "rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                      }
                    >
                      {m.role === "assistant" && (
                        <div className="mb-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                          {m.success ? <Bot className="size-3.5" /> : <CircleX className="size-3.5" />}
                          <span className="font-mono">{m.model}</span>
                          {m.errorMessage && <span className="text-destructive">{m.errorMessage}</span>}
                        </div>
                      )}
                      {m.role === "assistant" && !m.success
                        ? "Generation failed — your previous draft is untouched."
                        : m.content}
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (message.trim()) generate();
              }}
            >
              <Input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Ask for a modification… e.g. 'shorter, mention my Laravel APIs experience'"
                dir="auto"
                disabled={busy !== null}
              />
              <Button type="submit" size="icon" aria-label="Send" disabled={busy !== null || !message.trim()}>
                {busy === "generate" ? <Loader2 className="animate-spin" /> : <Send />}
              </Button>
            </form>
          </>
        )}
      </div>

      <div className="grid gap-1.5">
        <div className="flex items-center gap-1.5">
          <Label htmlFor="proposal-draft">Proposal draft</Label>
          {draft && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-6"
              aria-label="Copy proposal to clipboard"
              onClick={() => navigator.clipboard.writeText(draft)}
            >
              <Copy className="size-3.5" />
            </Button>
          )}
        </div>
        <Textarea
          id="proposal-draft"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={10}
          dir="auto"
          className="text-sm [unicode-bidi:plaintext]"
          placeholder="Generate a proposal above, or paste your own draft."
        />
        {draftChanged && (
          <div>
            <Button size="sm" variant="outline" onClick={saveDraft} disabled={busy !== null}>
              {busy === "save draft" ? <Loader2 className="animate-spin" /> : <Save />}
              Save draft
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {status !== "APPLIED" && (
          <Button onClick={markApplied} disabled={busy !== null}>
            {busy === "mark applied" ? <Loader2 className="animate-spin" /> : <Check />}
            Mark Applied
          </Button>
        )}
        {status !== "IGNORED" && status !== "ARCHIVED" && (
          <Button variant="outline" onClick={markIgnored} disabled={busy !== null}>
            {busy === "mark ignored" ? <Loader2 className="animate-spin" /> : <X />}
            Mark Ignored
          </Button>
        )}
      </div>
    </div>
  );
}
