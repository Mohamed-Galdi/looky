import { Skeleton } from "@/components/ui/skeleton";
import { JobsTableSkeleton } from "@/components/jobs/jobs-table-skeleton";

export default function JobsLoading() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-7 w-24" />
        <Skeleton className="mt-2 h-4 w-80" />
      </div>
      <JobsTableSkeleton />
    </div>
  );
}
