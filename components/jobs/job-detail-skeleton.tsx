import { Skeleton } from "@/components/ui/skeleton";

export function JobDetailSkeleton() {
  return (
    <div className="w-full max-w-6xl space-y-6">
      <Skeleton className="h-8 w-28" />

      <div className="space-y-1">
        <div className="flex items-center gap-3">
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-4 w-40" />
        </div>
        <Skeleton className="mt-3 h-8 w-full" />
        <Skeleton className="mt-2 h-8 w-2/3" />
        <Skeleton className="mt-2 h-4 w-96" />
        <div className="flex items-center gap-2 pt-1">
          <Skeleton className="h-6 w-28 rounded-full" />
          <Skeleton className="h-6 w-24 rounded-full" />
        </div>
      </div>

      <div className="space-y-1">
        <Skeleton className="h-4 w-44" />
        <div className="space-y-2.5 pt-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-4 w-full" />
          ))}
          <Skeleton className="h-4 w-11/12" />
        </div>
      </div>

      <div className="space-y-1">
        <Skeleton className="h-4 w-32" />
        <div className="space-y-2.5 pt-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-4 w-full" />
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <Skeleton className="h-4 w-40" />
        <div className="space-y-2.5 pt-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </div>

      <div className="space-y-1">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="mt-2 h-48 w-full rounded-lg" />
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-40" />
        </div>
      </div>

      <Skeleton className="h-9 w-36" />

      <div className="space-y-2">
        <Skeleton className="h-4 w-32" />
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}
