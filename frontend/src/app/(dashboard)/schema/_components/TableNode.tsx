"use client";

import { memo, useMemo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { KeyRound, Link2 } from "lucide-react";

import type { SchemaColumn, SchemaTable } from "@/lib/types";
import { cn } from "@/lib/utils";

function tableMapId(t: SchemaTable): string {
  return t.qualifiedName ?? (t.schema ? `${t.schema}.${t.name}` : t.name);
}

export type TableNodeData = {
  table: SchemaTable;
  dimmed: boolean;
  highlighted: boolean;
};

function sortColumns(cols: SchemaColumn[]) {
  return [...cols].sort((a, b) => {
    if (a.isPrimaryKey !== b.isPrimaryKey) return a.isPrimaryKey ? -1 : 1;
    if (a.isForeignKey !== b.isForeignKey) return a.isForeignKey ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function TableNodeComponent(props: NodeProps) {
  const { data, selected } = props;
  const { table, dimmed, highlighted } = data as TableNodeData;
  const cols = useMemo(() => sortColumns(table.columns), [table.columns]);

  return (
    <div
      className={cn(
        "rounded-xl border bg-surface-0 shadow-md ring-1 transition-opacity duration-200",
        dimmed ? "opacity-30 border-border" : "border-border opacity-100",
        highlighted && "schema-map-highlight border-brand-500 ring-brand-500/40",
        selected && "ring-2 ring-brand-600",
      )}
      style={{ width: 280 }}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-1 px-3 py-2">
        <div className="min-w-0 text-small font-bold text-text-primary truncate" title={tableMapId(table)}>
          {table.qualifiedName ?? (table.schema ? `${table.schema}.${table.name}` : table.name)}
        </div>
        <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-micro font-medium text-text-secondary">
          {table.rowCount.toLocaleString()} rows
        </span>
      </div>
      <div className="px-1 py-1">
        {cols.map((c) => (
          <div key={c.name} className="relative flex items-center gap-1 px-2 py-0.5 text-micro">
            <Handle
              id={`in-${c.name}`}
              type="target"
              position={Position.Left}
              className="!h-2 !w-2 !min-h-0 !min-w-0 !border-0 !bg-brand-500"
              aria-label={`Incoming references to ${c.name}`}
            />
            <span className="flex w-4 shrink-0 justify-center text-text-muted" aria-hidden>
              {c.isPrimaryKey ? <KeyRound className="h-3.5 w-3.5" /> : null}
              {!c.isPrimaryKey && c.isForeignKey ? <Link2 className="h-3.5 w-3.5" /> : null}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium text-text-primary">{c.name}</span>
            <span className="shrink-0 truncate text-text-muted" title={c.sqlType ?? c.type}>
              {c.sqlType ?? c.type}
            </span>
            <Handle
              id={`out-${c.name}`}
              type="source"
              position={Position.Right}
              className="!h-2 !w-2 !min-h-0 !min-w-0 !border-0 !bg-brand-600"
              aria-label={`Foreign keys from ${c.name}`}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export const TableNode = memo(TableNodeComponent);
