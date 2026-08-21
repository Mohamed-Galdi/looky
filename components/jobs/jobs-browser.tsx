"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { JobsTableJob } from "@/lib/jobs";
import type { PlatformSlug } from "@/lib/platforms/types";
import { JobsPlatformTabs } from "@/components/jobs/jobs-platform-tabs";
import { JobsTable } from "@/components/jobs/jobs-table";

interface JobsBrowserProps {
  platform: PlatformSlug;
  initialJobs: JobsTableJob[];
  initialTotal: number;
  initialDateFilter: DateFilter;
  pageSize: number;
  timezone: string;
}

type DateFilter = "today" | "all";

export function JobsBrowser({
  platform,
  initialJobs,
  initialTotal,
  initialDateFilter,
  pageSize,
  timezone,
}: JobsBrowserProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [pendingSlug, setPendingSlug] = useState<PlatformSlug | null>(null);

  useEffect(() => {
    setPendingSlug(null);
  }, [platform]);

  const selectPlatform = useCallback(
    (slug: PlatformSlug) => {
      if (slug === platform || isPending) return;
      setPendingSlug(slug);
      const params = new URLSearchParams(searchParams.toString());
      params.set("platform", slug);
      const url = `/jobs?${params.toString()}`;
      // Transition keeps the current UI mounted (dimmed below) until the
      // server-rendered table for the new platform is ready.
      startTransition(() => {
        router.push(url, { scroll: false });
      });
    },
    [isPending, platform, router, searchParams]
  );

  return (
    <div className="space-y-4">
      <JobsPlatformTabs current={platform} pending={isPending ? pendingSlug : null} onSelect={selectPlatform} />
      <div
        aria-busy={isPending}
        className={cn("relative transition-opacity", isPending && "pointer-events-none opacity-50")}
      >
        <JobsTable
          key={platform}
          platform={platform}
          initialJobs={initialJobs}
          initialTotal={initialTotal}
          initialDateFilter={initialDateFilter}
          pageSize={pageSize}
          timezone={timezone}
        />
        {isPending ? (
          <div className="absolute inset-0 grid place-items-center bg-background/40">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
