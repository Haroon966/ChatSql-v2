import type { Metadata } from "next";
import { Suspense } from "react";

import { TrainingPageClient } from "@/app/(dashboard)/training/_components/TrainingPageClient";

export const metadata: Metadata = {
  title: "SQL training",
};

export default function TrainingPage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Suspense fallback={<p className="text-small text-muted">Loading…</p>}>
        <TrainingPageClient />
      </Suspense>
    </div>
  );
}
