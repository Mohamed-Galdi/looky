import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { JobStatus } from "@prisma/client";

const STATUS_CONFIG: Record<
  JobStatus,
  { label: string; className: string; dotClass: string }
> = {
  NEW: {
    label: "New",
    className: "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400",
    dotClass: "bg-blue-500",
  },
  APPLIED: {
    label: "Applied",
    className: "border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-400",
    dotClass: "bg-violet-500",
  },
  IGNORED: {
    label: "Ignored",
    className: "border-slate-500/30 bg-slate-500/10 text-slate-500 dark:text-slate-400",
    dotClass: "bg-slate-500",
  },
  ARCHIVED: {
    label: "Archived",
    className: "border-slate-500/20 bg-muted text-muted-foreground",
    dotClass: "bg-slate-400",
  },
};

export function StatusBadge({ status }: { status: JobStatus }) {
  const config = STATUS_CONFIG[status];
  return (
    <Badge variant="outline" className={cn("gap-1.5", config.className)}>
      <span className={cn("size-1.5 rounded-full", config.dotClass)} />
      {config.label}
    </Badge>
  );
}
