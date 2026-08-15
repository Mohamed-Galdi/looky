"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleX, Loader2, RefreshCw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface JobDetailActionsProps {
  platform: string;
  jobId: string;
  status: string;
  proposal: string | null;
}

export function JobDetailActions({ platform, jobId, status, proposal }: JobDetailActionsProps) {
  const router = useRouter();
  const [draft, setDraft] = useState(proposal ?? "");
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
        setError(data?.error ?? `Failed to ${action}`);
        return;
      }
      router.refresh();
    } catch {
      setError(`Failed to ${action}`);
    } finally {
      setBusy(null);
    }
  }

  function markApplied() {
    act("mark applied", { method: "PATCH", body: { status: "APPLIED" } });
  }

  function markIgnored() {
    act("mark ignored", { method: "PATCH", body: { status: "IGNORED" } });
  }

  function regenerate() {
    act("regenerate", { method: "POST", path: "/regenerate" });
  }

  function saveDraft() {
    act("save draft", { method: "PATCH", body: { proposal: draft } });
  }

  const draftChanged = draft !== (proposal ?? "");

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <CircleX className="size-4" />
          {error}
        </div>
      )}

      <div className="grid gap-1.5">
        <Label htmlFor="proposal-draft">Generated Proposal</Label>
        <Textarea
          id="proposal-draft"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={10}
          dir="auto"
          className="text-sm [unicode-bidi:plaintext]"
          placeholder="Proposals are drafts — edit freely, then save."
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
            {busy === "mark ignored" ? <Loader2 className="animate-spin" /> : null}
            Mark Ignored
          </Button>
        )}
        <Button variant="outline" onClick={regenerate} disabled={busy !== null}>
          {busy === "regenerate" ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          Regenerate Proposal
        </Button>
      </div>
    </div>
  );
}
