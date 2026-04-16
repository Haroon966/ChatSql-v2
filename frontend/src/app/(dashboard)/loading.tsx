import { LoadingSkeleton } from "@/components/LoadingSkeleton";

export default function DashboardLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <LoadingSkeleton className="h-8 w-48 max-w-full" />
      <LoadingSkeleton className="h-40 w-full max-w-3xl" />
      <LoadingSkeleton className="h-32 w-full max-w-3xl" />
    </div>
  );
}
