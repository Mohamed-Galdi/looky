"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
import { startOfTodayUtc } from "@/lib/dates";
import type { JobsTableJob } from "@/lib/jobs";
import type { PlatformSlug } from "@/lib/platforms/types";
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

interface JobsTableProps {
  platform: PlatformSlug;
  initialJobs: JobsTableJob[];
  initialTotal: number;
  initialDateFilter: DateFilter;
  pageSize: number;
  timezone: string;
}

const ALL_STATUSES: JobStatus[] = ["NEW", "PROCESSING", "AI_FAILED", "READY", "APPLIED", "IGNORED", "ARCHIVED"];

const MAX_TITLE_CHARS = 60;

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}...`;
}

type DateFilter = "today" | "all";

interface JobsTableFilters {
  page: number;
  status: string;
  search: string;
  dateFilter: DateFilter;
}

export function JobsTable({ platform, initialJobs, initialTotal, initialDateFilter, pageSize, timezone }: JobsTableProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [jobs, setJobs] = useState(initialJobs);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>("");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>(initialDateFilter);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setDateFilter(initialDateFilter);
  }, [initialDateFilter]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    [timezone]
  );

  const refresh = useCallback(
    async (filters: JobsTableFilters) => {
      setLoading(true);
      setActionError(null);
      try {
        const params = new URLSearchParams();
        params.set("platform", platform);
        params.set("page", String(filters.page));
        params.set("pageSize", String(pageSize));
        if (filters.status) params.set("status", filters.status);
        if (filters.search) params.set("search", filters.search);
        if (filters.dateFilter === "today") {
          params.set("publishedAfter", startOfTodayUtc(timezone).toISOString());
        }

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
    [pageSize, platform, timezone]
  );

  const applyFilters = useCallback(
    (next: Partial<JobsTableFilters>) => {
      const filters: JobsTableFilters = {
        page: next.page ?? page,
        status: next.status ?? status,
        search: next.search ?? search,
        dateFilter: next.dateFilter ?? dateFilter,
      };
      setPage(filters.page);
      setStatus(filters.status);
      setSearch(filters.search);
      setDateFilter(filters.dateFilter);
      refresh(filters);
    },
    [page, status, search, dateFilter, refresh]
  );

  const setDateFilterAndUrl = useCallback(
    (f: DateFilter) => {
      applyFilters({ page: 1, dateFilter: f });
      const params = new URLSearchParams(searchParams.toString());
      params.set("platform", platform);
      if (f === "all") {
        params.set("dateFilter", "all");
      } else {
        params.delete("dateFilter");
      }
      router.replace(`/jobs?${params.toString()}`, { scroll: false });
    },
    [applyFilters, platform, router, searchParams]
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
    const onFocus = () => refresh({ page, status, search, dateFilter });
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh, page, status, search, dateFilter]);

  async function patchStatus(id: string, next: "APPLIED" | "IGNORED") {
    setPendingId(id);
    setActionError(null);
    try {
      const res = await fetch(`/api/jobs/${platform}/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      await refresh({ page, status, search, dateFilter });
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
        <div className="inline-flex rounded-lg border p-0.5">
          {(["today", "all"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setDateFilterAndUrl(f)}
              aria-pressed={dateFilter === f}
              className={cn(
                "rounded-md px-2.5 py-1 text-sm transition-colors",
                dateFilter === f
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {f === "today" ? "Today" : "All"}
            </button>
          ))}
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
        {status || search || dateFilter !== "today" ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              applyFilters({ page: 1, status: "", search: "", dateFilter: "today" });
              const params = new URLSearchParams(searchParams.toString());
              params.set("platform", platform);
              params.delete("dateFilter");
              router.replace(`/jobs?${params.toString()}`, { scroll: false });
            }}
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
                <TableHead>Title</TableHead>
                <TableHead>Details</TableHead>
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
                    onClick={() => window.open(`/jobs/${platform}/${job.id}`, "_blank", "noopener,noreferrer")}
                  >
                    <TableCell className="whitespace-nowrap" dir="auto">
                      <span className={cn("inline-flex items-center gap-2", !unread && "text-muted-foreground")}>
                        <span className={cn(unread && "font-semibold")}>{truncate(job.title, MAX_TITLE_CHARS)}</span>
                      </span>
                    </TableCell>
                    <TableCell className="max-w-44 truncate whitespace-nowrap text-muted-foreground">
                      {job.meta ?? "—"}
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
