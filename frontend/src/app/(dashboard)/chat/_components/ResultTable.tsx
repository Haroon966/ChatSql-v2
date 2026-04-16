"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";

import type { ColumnMeta } from "@/lib/types";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 50;

interface Props {
  rows: Record<string, unknown>[];
  columns: ColumnMeta[];
  className?: string;
}

export function ResultTable({ rows, columns, className }: Props) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    if (!sortKey) return rows;
    const copy = [...rows];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === bv) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "asc" ? av - bv : bv - av;
      }
      const as = String(av);
      const bs = String(bv);
      return sortDir === "asc" ? as.localeCompare(bs) : bs.localeCompare(as);
    });
    return copy;
  }, [rows, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const slice = sorted.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  function toggleSort(name: string) {
    if (sortKey === name) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(name);
      setSortDir("asc");
    }
    setPage(0);
  }

  if (columns.length === 0) {
    return <p className="text-small text-text-secondary">No tabular columns in this result.</p>;
  }

  return (
    <div className={cn("overflow-x-auto rounded-xl border border-border", className)}>
      <table className="w-full min-w-[20rem] border-collapse text-left text-small">
        <thead className="bg-surface-1 text-micro font-semibold uppercase tracking-wide text-text-muted">
          <tr>
            {columns.map((c) => (
              <th key={c.name} className="border-b border-border px-3 py-2">
                <button
                  type="button"
                  className="inline-flex min-h-[2.25rem] items-center gap-1 rounded px-1 text-text-secondary hover:text-text-primary focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1"
                  onClick={() => toggleSort(c.name)}
                >
                  {c.name}
                  {sortKey === c.name ? (
                    sortDir === "asc" ? (
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                    )
                  ) : null}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="border-b border-border bg-surface-1 px-3 py-8 text-center text-small text-text-secondary"
              >
                <p className="font-medium text-text-primary">No rows returned</p>
                <p className="mt-1 text-text-secondary">Try broader filters or different wording.</p>
              </td>
            </tr>
          ) : (
            slice.map((row, ri) => (
              <tr key={ri} className="odd:bg-surface-0 even:bg-surface-1">
                {columns.map((c) => (
                  <td key={c.name} className="border-b border-border px-3 py-2 text-text-primary">
                    {formatCell(row[c.name])}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
      {sorted.length > PAGE_SIZE ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-1 px-3 py-2 text-micro text-text-secondary">
          <span>
            Page {safePage + 1} of {pageCount} ({sorted.length} rows)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safePage <= 0}
              className="min-h-[36px] rounded-md border border-border bg-surface-0 px-3 py-1.5 font-medium text-text-primary hover:bg-surface-2 focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1 disabled:cursor-not-allowed disabled:opacity-40"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= pageCount - 1}
              className="min-h-[36px] rounded-md border border-border bg-surface-0 px-3 py-1.5 font-medium text-text-primary hover:bg-surface-2 focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1 disabled:cursor-not-allowed disabled:opacity-40"
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function formatCell(v: unknown) {
  if (v == null) return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
