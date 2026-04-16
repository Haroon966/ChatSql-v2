import type { Metadata } from "next";

import { ReportDetailClient } from "@/app/(dashboard)/reports/_components/ReportDetailClient";

export const metadata: Metadata = {
  title: "Report",
};

export default async function ReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ReportDetailClient reportId={id} />
    </div>
  );
}
