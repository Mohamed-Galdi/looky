"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { JobStatus } from "@prisma/client";
import {
  Bell,
  BellOff,
  Check,
  ExternalLink,
  Loader2,
  MoreHorizontal,
  Search,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusBadge } from "@/components/jobs/status-badge";

export interface JobsTableJob {
  id: string;
  title: string;
  platform: string;
  url: string;
  publishedAt: string;
  lastSeenAt: string;
  keywordScore: number;
  aiScore: number | null;
  status: JobStatus;
  notified: boolean;
  appliedAt: string | null;
  viewedAt: string | null;
  feed: { name: string } | null;
}

interface JobsTableProps {
  initialJobs: JobsTableJob[];
  initialTotal: number;
  pageSize: number;
  platforms: { value: string; label: string }[];
  timezone: string;
}

const ALL_STATUSES: JobStatus[] = ["NEW", "PROCESSING", "AI_FAILED", "READY", "APPLIED", "IGNORED", "ARCHIVED"];

export function JobsTable({ initialJobs, initialTotal, pageSize, platforms, timezone }: JobsTableProps) {
  const [jobs, setJobs] = useState(initialJobs);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>("");
  const [platform, setPlatform] = useState<string>("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        timeZone: timezone,
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    [timezone]
  );

  const refresh = useCallback(
    async (filters: { page: number; status: string; platform: string; search: string }) => {
      setLoading(true);
      setActionError(null);
      try {
        const params = new URLSearchParams();
        params.set("page", String(filters.page));
        params.set("pageSize", String(pageSize));
        if (filters.status) params.set("status", filters.status);
        if (filters.platform) params.set("platform", filters.platform);
        if (filters.search) params.set("search", filters.search);

        const res = await fetch(`/api/jobs?${params.toString()}`);
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        const data = await res.json();
        setJobs(data.jobs);
        setTotal(data.total);
      } catch {
        setActionError("Failed to load jobs. Try again.");
      } finally {
        setLoading(false);
      }
    },
    [pageSize]
  );

  const applyFilters = useCallback(
    (next: { page?: number; status?: string; platform?: string; search?: string }) => {
      const filters = {
        page: next.page ?? page,
        status: next.status ?? status,
        platform: next.platform ?? platform,
        search: next.search ?? search,
      };
      setPage(filters.page);
      setStatus(filters.status);
      setPlatform(filters.platform);
      setSearch(filters.search);
      refresh(filters);
    },
    [page, status, platform, search, refresh]
  );

  const onSearchChange = (value: string) => {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => applyFilters({ page: 1, search: value }), 400);
  };

  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, []);

  // Jobs open in a new tab, so refetch the current page when the user returns
  // so newly-viewed jobs lose their unread styling (email-inbox behaviour).
  useEffect(() => {
    const onFocus = () => refresh({ page, status, platform, search });
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh, page, status, platform, search]);

  async function patchStatus(id: string, next: "APPLIED" | "IGNORED") {
    setPendingId(id);
    setActionError(null);
    try {
      const res = await fetch(`/api/jobs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      await refresh({ page, status, platform, search });
    } catch {
      setActionError("Action failed. Try again.");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search title…"
            className="pl-8"
          />
        </div>
        <Select value={status} onValueChange={(v) => applyFilters({ page: 1, status: v })}>
          <SelectTrigger className="w-40" aria-label="Filter by status">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">All statuses</SelectItem>
            {ALL_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_LABELS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={platform} onValueChange={(v) => applyFilters({ page: 1, platform: v })}>
          <SelectTrigger className="w-44" aria-label="Filter by platform">
            <SelectValue placeholder="All platforms" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">All platforms</SelectItem>
            {platforms.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(status || platform || search) ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => applyFilters({ page: 1, status: "", platform: "", search: "" })}
          >
            <X />
            Clear
          </Button>
        ) : null}
        <div className="ml-auto text-sm text-muted-foreground">{total} job{total === 1 ? "" : "s"}</div>
      </div>

      {actionError ? <p className="text-sm text-destructive">{actionError}</p> : null}

      <div className="rounded-lg border">
        <div className={cn("transition-opacity", loading && "pointer-events-none opacity-50")}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Platform</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Published</TableHead>
                <TableHead>Checked</TableHead>
                <TableHead className="text-right">Keyword</TableHead>
                <TableHead className="text-right">AI</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Notified</TableHead>
                <TableHead>Applied</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {jobs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-32 text-center text-muted-foreground">
                    No jobs match these filters.
                  </TableCell>
                </TableRow>
              ) : (
                jobs.map((job) => {
                  const unread = job.viewedAt === null;
                  return (
                  <TableRow
                    key={job.id}
                    className={cn("cursor-pointer", unread && "bg-accent/40")}
                    onClick={() => window.open(`/jobs/${job.id}`, "_blank", "noopener,noreferrer")}
                  >
                    <TableCell className={cn("whitespace-nowrap font-medium", !unread && "text-muted-foreground")}>
                      {job.feed?.name ?? job.platform}
                    </TableCell>
                    <TableCell className="max-w-96 truncate" dir="auto">
                      <span className={cn("inline-flex items-center gap-2", !unread && "text-muted-foreground")}>
                        <span className={cn(unread && "font-semibold")}>{job.title}</span>
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {dateFmt.format(new Date(job.publishedAt))}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {dateFmt.format(new Date(job.lastSeenAt))}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{job.keywordScore}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {job.aiScore ?? "—"}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={job.status} />
                    </TableCell>
                    <TableCell>
                      {job.notified ? (
                        <Bell className="size-4 text-emerald-500" />
                      ) : (
                        <BellOff className="size-4 text-muted-foreground/50" />
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {job.appliedAt ? dateFmt.format(new Date(job.appliedAt)) : "—"}
                    </TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-8" aria-label="Job actions">
                            {pendingId === job.id ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <MoreHorizontal className="size-4" />
                            )}
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuItem
                            disabled={job.status === "APPLIED"}
                            onClick={() => patchStatus(job.id, "APPLIED")}
                          >
                            <Check />
                            Mark Applied
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={job.status === "IGNORED"}
                            onClick={() => patchStatus(job.id, "IGNORED")}
                          >
                            <X />
                            Mark Ignored
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem asChild>
                            <a href={job.url} target="_blank" rel="noopener noreferrer">
                              <ExternalLink />
                              Open Original
                            </a>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Page {page} of {totalPages}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => applyFilters({ page: page - 1 })}>
            Previous
          </Button>
          <Button variant="outline" size="sm" disabled={page >= totalPages || loading} onClick={() => applyFilters({ page: page + 1 })}>
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

const STATUS_LABELS: Record<JobStatus, string> = {
  NEW: "New",
  PROCESSING: "Processing",
  AI_FAILED: "AI failed",
  READY: "Ready",
  APPLIED: "Applied",
  IGNORED: "Ignored",
  ARCHIVED: "Archived",
};
