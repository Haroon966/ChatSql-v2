import type { Metadata } from "next";
import { Suspense } from "react";

import { ReportsPageClient } from "@/app/(dashboard)/reports/_components/ReportsPageClient";

export const metadata: Metadata = {
  title: "Reports",
};

export default function ReportsPage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Suspense fallback={<p className="text-small text-muted">Loading…</p>}>
        <ReportsPageClient />
      </Suspense>
    </div>
  );
}
