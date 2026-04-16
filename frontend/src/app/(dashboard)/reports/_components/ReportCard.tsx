"use client";

import Link from "next/link";
import { Calendar, Rows3, Trash2 } from "lucide-react";

import type { ReportListItem } from "@/lib/types";
import { ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

const SCHEDULE_LABEL: Record<ReportListItem["schedule"], string> = {
  manual: "Manual",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
};

interface Props {
  report: ReportListItem;
  isAdmin: boolean;
  onRequestDelete: (report: ReportListItem) => void;
  className?: string;
}

export function ReportCard({ report, isAdmin, onRequestDelete, className }: Props) {
  return (
    <article
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-border bg-surface-0 p-4 shadow-sm transition-shadow hover:shadow-md",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-title text-text-primary truncate">
            <Link href={`${ROUTES.reports}/${report.id}`} className="hover:text-brand-600 focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500 rounded">
              {report.name}
            </Link>
          </h2>
          {report.description ? (
            <p className="text-small text-text-secondary mt-1 line-clamp-2">{report.description}</p>
          ) : null}
        </div>
        {isAdmin ? (
          <button
            type="button"
            onClick={() => onRequestDelete(report)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border text-text-secondary hover:bg-error/10 hover:text-error focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500"
            aria-label={`Delete report ${report.name}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <dl className="grid grid-cols-2 gap-2 text-micro text-muted sm:grid-cols-3">
        <div className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <div>
            <dt className="sr-only">Last run</dt>
            <dd>{report.lastRunAt ? new Date(report.lastRunAt).toLocaleString() : "Never"}</dd>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Rows3 className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <div>
            <dt className="sr-only">Last run rows</dt>
            <dd>{report.lastRunRowCount != null ? report.lastRunRowCount.toLocaleString() : "—"}</dd>
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <dt className="sr-only">Schedule</dt>
          <dd>
            <span className="rounded-full bg-surface-1 px-2 py-0.5 font-medium text-text-secondary">
              {SCHEDULE_LABEL[report.schedule]}
            </span>
          </dd>
        </div>
      </dl>
    </article>
  );
}
