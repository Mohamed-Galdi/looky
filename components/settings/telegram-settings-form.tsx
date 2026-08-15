"use client";

import { useState } from "react";
import { Check, CircleX, Loader2, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface TelegramSettingsData {
  telegramBotTokenConfigured: boolean;
  telegramChatIdConfigured: boolean;
  upworkTelegramThreshold: number;
  baaeedTelegramThreshold: number;
}

interface TestResult {
  ok: boolean;
  error?: string;
}

interface TelegramSettingsFormProps {
  initial: TelegramSettingsData;
}

const sectionLabel = "text-sm font-medium";

export function TelegramSettingsForm({ initial }: TelegramSettingsFormProps) {
  const [form, setForm] = useState<TelegramSettingsData>(initial);
  const [botToken, setBotToken] = useState("");
  const [chatId, setChatId] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  async function save() {
    setSaving(true);
    setSaved(false);
    setError(null);

    const payload = {
      telegramBotToken: botToken.trim() || undefined,
      telegramChatId: chatId.trim() || undefined,
      upworkTelegramThreshold: form.upworkTelegramThreshold,
      baaeedTelegramThreshold: form.baaeedTelegramThreshold,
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
      const data = await res.json();
      setBotToken("");
      setChatId("");
      setSaved(true);
      setForm((prev) => ({
        ...prev,
        telegramBotTokenConfigured: data.settings?.telegramBotTokenConfigured ?? prev.telegramBotTokenConfigured,
        telegramChatIdConfigured: data.settings?.telegramChatIdConfigured ?? prev.telegramChatIdConfigured,
      }));
    } catch {
      setError("Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  async function runTest() {
    setTesting(true);
    setTestResult(null);
    setError(null);
    try {
      const res = await fetch("/api/telegram/test", { method: "POST" });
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

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="telegram-bot-token">Bot token</Label>
          <Input
            id="telegram-bot-token"
            type="password"
            value={botToken}
            onChange={(e) => setBotToken(e.target.value)}
            placeholder={form.telegramBotTokenConfigured ? "Configured — leave blank to keep" : "123456:ABC-DEF…"}
            autoComplete="off"
          />
          <p className="text-xs text-muted-foreground">
            From <code className="rounded bg-muted px-1">@BotFather</code>. Leave blank to keep the current value.
          </p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="telegram-chat-id">Chat ID</Label>
          <Input
            id="telegram-chat-id"
            value={chatId}
            onChange={(e) => setChatId(e.target.value)}
            placeholder={form.telegramChatIdConfigured ? "Configured — leave blank to keep" : "123456789"}
            autoComplete="off"
          />
          <p className="text-xs text-muted-foreground">
            Message your bot once, then read it from{" "}
            <code className="rounded bg-muted px-1">getUpdates</code>.
          </p>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="telegram-threshold-upwork">Upwork notification threshold</Label>
          <Input
            id="telegram-threshold-upwork"
            type="number"
            min="0"
            max="100"
            value={form.upworkTelegramThreshold}
            onChange={(e) => setForm((prev) => ({ ...prev, upworkTelegramThreshold: Number(e.target.value) }))}
          />
          <p className="text-xs text-muted-foreground">
            Minimum AI score before an Upwork job triggers a Telegram message.
          </p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="telegram-threshold-baaeed">Baaeed notification threshold</Label>
          <Input
            id="telegram-threshold-baaeed"
            type="number"
            min="0"
            max="100"
            value={form.baaeedTelegramThreshold}
            onChange={(e) => setForm((prev) => ({ ...prev, baaeedTelegramThreshold: Number(e.target.value) }))}
          />
          <p className="text-xs text-muted-foreground">
            Minimum AI score before a Baaeed job triggers a Telegram message.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <span className={sectionLabel}>Status</span>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={form.telegramBotTokenConfigured && form.telegramChatIdConfigured ? "secondary" : "outline"}>
              {form.telegramBotTokenConfigured && form.telegramChatIdConfigured ? "Configured" : "Not configured"}
            </Badge>
            {form.telegramBotTokenConfigured && !form.telegramChatIdConfigured && (
              <Badge variant="outline">Missing chat ID</Badge>
            )}
            {!form.telegramBotTokenConfigured && form.telegramChatIdConfigured && (
              <Badge variant="outline">Missing bot token</Badge>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : saved ? <Check /> : null}
          {saved ? "Saved" : "Save settings"}
        </Button>
        <Button variant="outline" onClick={runTest} disabled={testing}>
          {testing ? <Loader2 className="animate-spin" /> : <Send />}
          {testing ? "Sending…" : "Send test notification"}
        </Button>
      </div>

      {testResult && (
        <div
          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
            testResult.ok
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {testResult.ok ? (
            <>
              <Check className="mt-0.5 size-4 shrink-0" />
              Test notification sent — check your Telegram.
            </>
          ) : (
            <>
              <CircleX className="mt-0.5 size-4 shrink-0" />
              {testResult.error ?? "Test failed"}
            </>
          )}
        </div>
      )}
    </div>
  );
}
