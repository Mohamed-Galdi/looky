"use client";

import { useState } from "react";
import {
  Check,
  CircleCheck,
  CircleX,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Rss,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { Textarea } from "@/components/ui/textarea";

interface FeedRow {
  id: string;
  name: string;
  platform: string;
  rssUrl: string;
  enabled: boolean;
  checkInterval: number;
  promptOverride: string | null;
  lastCheckedAt: string | null;
  createdAt: string;
  _count?: { jobs: number };
}

interface TestResult {
  ok: boolean;
  feedTitle: string | null;
  itemCount: number;
  firstItem: {
    title: string;
    url: string;
    company?: string | null;
    publishedAt: string;
  } | null;
  error?: string;
}

const emptyForm = {
  name: "",
  platform: "",
  rssUrl: "",
  checkInterval: 600,
  promptOverride: "",
  enabled: true,
};

export function PlatformsManager({ feeds: initialFeeds }: { feeds: FeedRow[] }) {
  const [feeds, setFeeds] = useState<FeedRow[]>(initialFeeds);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<FeedRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testingUrl, setTestingUrl] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [testDialogOpen, setTestDialogOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [managerError, setManagerError] = useState<string | null>(null);

  function openAdd() {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setDialogOpen(true);
  }

  function openEdit(feed: FeedRow) {
    setEditing(feed);
    setForm({
      name: feed.name,
      platform: feed.platform,
      rssUrl: feed.rssUrl,
      checkInterval: feed.checkInterval,
      promptOverride: feed.promptOverride ?? "",
      enabled: feed.enabled,
    });
    setFormError(null);
    setDialogOpen(true);
  }

  function updateForm<K extends keyof typeof emptyForm>(key: K, value: (typeof emptyForm)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function saveFeed() {
    setSaving(true);
    setFormError(null);

    const payload = {
      name: form.name,
      platform: form.platform,
      rssUrl: form.rssUrl,
      checkInterval: Number(form.checkInterval) || 600,
      promptOverride: form.promptOverride.trim() || null,
      enabled: form.enabled,
    };

    const res = editing
      ? await fetch(`/api/feeds/${editing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      : await fetch("/api/feeds", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setFormError(data?.error ?? "Failed to save feed");
      setSaving(false);
      return;
    }

    const saved = await res.json();
    setFeeds((prev) =>
      editing
        ? prev.map((f) => (f.id === saved.id ? { ...f, ...saved, _count: f._count } : f))
        : [...prev, saved].sort((a, b) => a.name.localeCompare(b.name))
    );
    setSaving(false);
    setDialogOpen(false);
  }

  async function toggleEnabled(feed: FeedRow, enabled: boolean) {
    const previous = feed.enabled;
    setFeeds((prev) => prev.map((f) => (f.id === feed.id ? { ...f, enabled } : f)));
    setManagerError(null);

    const res = await fetch(`/api/feeds/${feed.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });

    if (!res.ok) {
      setFeeds((prev) => prev.map((f) => (f.id === feed.id ? { ...f, enabled: previous } : f)));
      setManagerError("Failed to update feed");
    }
  }

  async function runTest(url: string) {
    setTestingUrl(url);
    setTestResult(null);
    setTestDialogOpen(true);
    try {
      const res = await fetch("/api/feeds/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rssUrl: url }),
      });
      const data = await res.json();
      setTestResult(data);
    } catch {
      setTestResult({ ok: false, feedTitle: null, itemCount: 0, firstItem: null, error: "Request failed" });
    } finally {
      setTestingUrl(null);
    }
  }

  async function deleteFeed(feed: FeedRow) {
    setManagerError(null);
    const res = await fetch(`/api/feeds/${feed.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setManagerError(data?.error ?? "Failed to delete feed");
    } else {
      setFeeds((prev) => prev.filter((f) => f.id !== feed.id));
    }
    setConfirmDeleteId(null);
  }

  const checkedInMinutes = (feed: FeedRow) => {
    if (!feed.lastCheckedAt) return "Never checked";
    const diff = Date.now() - new Date(feed.lastCheckedAt).getTime();
    if (diff < 60_000) return "Just now";
    return `${Math.max(1, Math.round(diff / 60_000))}m ago`;
  };

  return (
    <div className="flex flex-col gap-4">
      {managerError && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <CircleX className="size-4" />
          {managerError}
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Add RSS feeds from freelance platforms. Enable them and the scheduled check ingests new jobs.
        </p>
        <Button onClick={openAdd}>
          <Plus />
          Add platform
        </Button>
      </div>

      <div className="rounded-xl ring-1 ring-foreground/10">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Enabled</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Platform</TableHead>
              <TableHead>RSS URL</TableHead>
              <TableHead>Jobs</TableHead>
              <TableHead>Last checked</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {feeds.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-20 text-center text-muted-foreground">
                  No platforms yet — add your first RSS feed.
                </TableCell>
              </TableRow>
            ) : (
              feeds.map((feed) => (
                <TableRow key={feed.id}>
                  <TableCell>
                    <Switch checked={feed.enabled} onCheckedChange={(v) => toggleEnabled(feed, v)} aria-label={`Toggle ${feed.name}`} />
                  </TableCell>
                  <TableCell className="font-medium">{feed.name}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{feed.platform}</Badge>
                  </TableCell>
                  <TableCell className="max-w-56 truncate text-muted-foreground" title={feed.rssUrl}>
                    {feed.rssUrl}
                  </TableCell>
                  <TableCell>{feed._count?.jobs ?? 0}</TableCell>
                  <TableCell className="text-muted-foreground">{checkedInMinutes(feed)}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => runTest(feed.rssUrl)}>
                        <Rss />
                        Test feed
                      </Button>
                      {confirmDeleteId === feed.id ? (
                        <div className="flex items-center gap-1">
                          <Button size="sm" variant="destructive" onClick={() => deleteFeed(feed)}>
                            Confirm
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteId(null)}>
                            <Check />
                          </Button>
                        </div>
                      ) : (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label="Feed actions">
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEdit(feed)}>
                              <Pencil />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem variant="destructive" onClick={() => setConfirmDeleteId(feed.id)}>
                              <Trash2 />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit platform" : "Add platform"}</DialogTitle>
            <DialogDescription>
              Feed details. Use Test feed to confirm the URL parses before saving.
            </DialogDescription>
          </DialogHeader>

          {formError && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <CircleX className="size-4" />
              {formError}
            </div>
          )}

          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="feed-name">Name</Label>
              <Input id="feed-name" value={form.name} onChange={(e) => updateForm("name", e.target.value)} placeholder="Baaeed" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="feed-platform">Platform slug</Label>
              <Input id="feed-platform" value={form.platform} onChange={(e) => updateForm("platform", e.target.value)} placeholder="baaeed" />
              <p className="text-xs text-muted-foreground">Unique lowercase identifier — also the dedup namespace.</p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="feed-url">RSS URL</Label>
              <Input id="feed-url" value={form.rssUrl} onChange={(e) => updateForm("rssUrl", e.target.value)} placeholder="https://..." />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="feed-interval">Check interval (s)</Label>
                <Input id="feed-interval" type="number" min={60} value={form.checkInterval} onChange={(e) => updateForm("checkInterval", Number(e.target.value))} />
              </div>
              <div className="flex items-end gap-2">
                <Label className="mb-1">Enabled</Label>
                <Switch checked={form.enabled} onCheckedChange={(v) => updateForm("enabled", v)} />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="feed-override">Platform prompt override</Label>
              <Textarea id="feed-override" value={form.promptOverride} onChange={(e) => updateForm("promptOverride", e.target.value)} placeholder="Optional — appended to the AI system prompt for this platform" rows={2} />
            </div>
          </div>

          <DialogFooter className="flex-col-reverse sm:flex-row sm:justify-between">
            <Button variant="outline" onClick={() => runTest(form.rssUrl)} disabled={!form.rssUrl || testingUrl !== null}>
              {testingUrl !== null ? <Loader2 className="animate-spin" /> : <Rss />}
              Test feed
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={saveFeed} disabled={saving || !form.name || !form.platform || !form.rssUrl}>
                {saving ? <Loader2 className="animate-spin" /> : null}
                {editing ? "Save changes" : "Add platform"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={testDialogOpen} onOpenChange={setTestDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Feed test result</DialogTitle>
          </DialogHeader>
          {testingUrl ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Fetching and parsing…
            </div>
          ) : testResult ? (
            <div className="flex flex-col gap-3">
              {testResult.ok ? (
                <>
                  <div className="flex items-center gap-2 text-sm">
                    <CircleCheck className="size-4 text-green-600" />
                    <span className="font-medium">{testResult.feedTitle ?? "Untitled feed"}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Parsed {testResult.itemCount} item{testResult.itemCount === 1 ? "" : "s"}.
                  </p>
                  {testResult.firstItem && (
                    <div className="flex flex-col gap-1 rounded-lg bg-muted/50 p-3">
                      <p className="text-xs text-muted-foreground">First item</p>
                      <p className="text-sm font-medium">{testResult.firstItem.title}</p>
                      {testResult.firstItem.company && (
                        <p className="text-xs text-muted-foreground">{testResult.firstItem.company}</p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {new Date(testResult.firstItem.publishedAt).toLocaleString()}
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-start gap-2 text-sm text-destructive">
                  <CircleX className="mt-0.5 size-4 shrink-0" />
                  <span>{testResult.error ?? "Failed to parse this feed."}</span>
                </div>
              )}
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setTestDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
