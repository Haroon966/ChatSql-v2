"use client";

import { Download, RotateCcw, Search } from "lucide-react";

import { cn } from "@/lib/utils";

interface Props {
  filter: string;
  onFilterChange: (v: string) => void;
  onResetLayout: () => void;
  onExportPng: () => void;
  highlightCount: number;
  className?: string;
}

export function SchemaToolbar({
  filter,
  onFilterChange,
  onResetLayout,
  onExportPng,
  highlightCount,
  className,
}: Props) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-xl border border-border bg-surface-1 p-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="relative min-w-0 flex-1 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" aria-hidden />
        <input
          type="search"
          value={filter}
          onChange={(e) => onFilterChange(e.target.value)}
          placeholder="Filter tables by name…"
          className="w-full rounded-lg border border-border bg-surface-0 py-2 pl-9 pr-3 text-small text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          aria-label="Filter tables"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {highlightCount > 0 ? (
          <span className="text-micro text-brand-700">
            Highlighting {highlightCount} table{highlightCount === 1 ? "" : "s"} from last query
          </span>
        ) : (
          <span className="text-micro text-muted">Run a chat query to highlight used tables here.</span>
        )}
        <button
          type="button"
          onClick={onResetLayout}
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-0 px-3 py-2 text-small font-medium text-text-secondary hover:bg-surface-2 focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <RotateCcw className="h-4 w-4" aria-hidden />
          Reset layout
        </button>
        <button
          type="button"
          onClick={onExportPng}
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-0 px-3 py-2 text-small font-medium text-text-secondary hover:bg-surface-2 focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Download className="h-4 w-4" aria-hidden />
          Export PNG
        </button>
      </div>
    </div>
  );
}
