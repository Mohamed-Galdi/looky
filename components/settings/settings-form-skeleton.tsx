import { Skeleton } from "@/components/ui/skeleton";

export function SettingsFormSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="rounded-lg border p-4">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="mt-2 h-3 w-64" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 2 }).map((_, j) => (
              <div key={j} className="space-y-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-9 w-full" />
              </div>
            ))}
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-20 w-full" />
          </div>
        </div>
      ))}
      <Skeleton className="h-10 w-36 self-end" />
    </div>
  );
}
