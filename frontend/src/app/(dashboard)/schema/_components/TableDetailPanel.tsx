"use client";

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import type { SchemaColumn, SchemaTable } from "@/lib/types";
import { cn } from "@/lib/utils";

function tableMapId(t: SchemaTable): string {
  return t.qualifiedName ?? (t.schema ? `${t.schema}.${t.name}` : t.name);
}

interface Props {
  table: SchemaTable | null;
  accessToken: string | undefined;
  onClose: () => void;
  className?: string;
}

export function TableDetailPanel({ table, accessToken, onClose, className }: Props) {
  const tableRef = table ? tableMapId(table) : "";

  const { data, isLoading, isError } = useQuery({
    queryKey: ["schemaSample", accessToken, tableRef],
    queryFn: () => api.schema.sample(accessToken!, tableRef),
    enabled: Boolean(accessToken && table && tableRef),
  });

  if (!table) return null;

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-40 bg-black/20 md:bg-black/10"
        aria-label="Close table details"
        onClick={onClose}
      />
      <aside
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-border bg-surface-0 shadow-xl transition-transform duration-200",
          className,
        )}
        role="dialog"
        aria-modal="true"
        aria-labelledby="schema-panel-title"
      >
        <div className="flex items-start justify-between gap-2 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 id="schema-panel-title" className="text-title text-text-primary truncate">
              {tableMapId(table)}
            </h2>
            <p className="text-micro text-muted">~{table.rowCount.toLocaleString()} rows (estimate)</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-2 py-1 text-small text-text-secondary hover:bg-surface-1"
          >
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3">
          <h3 className="text-small font-semibold text-text-primary">Columns</h3>
          <ul className="mt-2 space-y-2">
            {table.columns.map((c: SchemaColumn) => (
              <li key={c.name} className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-small">
                <div className="font-medium text-text-primary">{c.name}</div>
                <div className="text-micro text-muted">
                  {c.sqlType ?? c.type}
                  {c.nullable ? " · nullable" : " · not null"}
                  {c.isPrimaryKey ? " · primary key" : ""}
                  {c.isForeignKey ? ` · FK → ${c.referencesTable}.${c.referencesColumn}` : ""}
                </div>
                {c.columnDefault != null && c.columnDefault !== "" ? (
                  <div className="text-micro text-text-secondary mt-1">Default: {c.columnDefault}</div>
                ) : null}
              </li>
            ))}
          </ul>

          <h3 className="mt-6 text-small font-semibold text-text-primary">Sample rows (up to 5)</h3>
          {!accessToken ? (
            <p className="text-micro text-muted mt-2">Sign in to load sample data.</p>
          ) : isLoading ? (
            <p className="text-micro text-muted mt-2">Loading sample…</p>
          ) : isError ? (
            <p className="text-micro text-error mt-2">Could not load sample rows.</p>
          ) : data && data.rows.length === 0 ? (
            <p className="text-micro text-muted mt-2">No rows in this table.</p>
          ) : data ? (
            <div className="mt-2 overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[12rem] text-left text-micro">
                <thead className="bg-surface-1 text-muted">
                  <tr>
                    {data.columns.map((col) => (
                      <th key={col.name} className="border-b border-border px-2 py-1 font-medium">
                        {col.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row, ri) => (
                    <tr key={ri} className="odd:bg-surface-0 even:bg-surface-1">
                      {data.columns.map((col) => (
                        <td key={col.name} className="border-b border-border px-2 py-1 text-text-secondary">
                          {formatCell(row[col.name])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </aside>
    </>
  );
}

function formatCell(v: unknown) {
  if (v == null) return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
