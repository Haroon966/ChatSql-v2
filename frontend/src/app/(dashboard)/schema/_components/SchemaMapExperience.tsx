"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  type Edge,
  type Node,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { toPng } from "html-to-image";
import { toast } from "sonner";

import type { SchemaData, SchemaRelationship, SchemaTable } from "@/lib/types";
import { useSchemaStore } from "@/store/schemaStore";

import { layoutWithDagre, SCHEMA_NODE_WIDTH, tableNodeHeight } from "./schemaLayout";
import { SchemaToolbar } from "./SchemaToolbar";
import { TableDetailPanel } from "./TableDetailPanel";
import { type TableNodeData, TableNode } from "./TableNode";

const POSITIONS_KEY = "chatsql-schema-positions-v1";

function tableMapId(t: SchemaTable): string {
  return t.qualifiedName ?? (t.schema ? `${t.schema}.${t.name}` : t.name);
}

function readStoredPositions(): Record<string, { x: number; y: number }> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(POSITIONS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, { x: number; y: number }>;
  } catch {
    return {};
  }
}

function writeStoredPositions(nodes: Array<{ id: string; position: { x: number; y: number } }>) {
  const o: Record<string, { x: number; y: number }> = {};
  nodes.forEach((n) => {
    o[n.id] = n.position;
  });
  localStorage.setItem(POSITIONS_KEY, JSON.stringify(o));
}

function buildEdges(relationships: SchemaRelationship[]) {
  return relationships.map((rel) => ({
    id: rel.id,
    source: rel.sourceTable,
    target: rel.targetTable,
    sourceHandle: `out-${rel.sourceColumn}`,
    targetHandle: `in-${rel.targetColumn}`,
    animated: true,
    type: "smoothstep" as const,
    label: "FK",
    markerEnd: { type: MarkerType.ArrowClosed, color: "#4361ee" },
    style: { stroke: "#94a3b8", strokeWidth: 1.5 },
    labelStyle: { fill: "#64748b", fontSize: 10, fontWeight: 500 },
    labelBgPadding: [4, 4] as [number, number],
    labelBgBorderRadius: 4,
    labelBgStyle: { fill: "#f8fafc" },
  }));
}

function buildNodes(tables: SchemaTable[], appliedFilter: string, highlights: string[]): Node<TableNodeData>[] {
  return tables.map((t) => {
    const id = tableMapId(t);
    const h = tableNodeHeight(t.columns.length);
    const filterLc = appliedFilter.toLowerCase();
    const dim = Boolean(
      appliedFilter && !id.toLowerCase().includes(filterLc) && !t.name.toLowerCase().includes(filterLc),
    );
    const hi = highlights.some((hlt) => hlt === id || hlt === t.name || id.endsWith(`.${hlt}`));
    return {
      id,
      type: "tableNode",
      position: { x: 0, y: 0 },
      data: { table: t, dimmed: dim, highlighted: hi },
      style: { width: SCHEMA_NODE_WIDTH, height: h },
    } satisfies Node<TableNodeData>;
  });
}

interface CanvasProps {
  schema: SchemaData;
  accessToken: string | undefined;
}

function SchemaCanvas({ schema, accessToken }: CanvasProps) {
  const { fitView, getNodes } = useReactFlow();
  const highlightedTables = useSchemaStore((s) => s.highlightedTables);
  const highlightCount = highlightedTables.length;

  const [filter, setFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<TableNodeData>>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const didFit = useRef(false);

  const nodeTypes = useMemo(() => ({ tableNode: TableNode }), []);

  const selectedTable = useMemo(
    () => schema.tables.find((t) => tableMapId(t) === selectedId) ?? null,
    [schema.tables, selectedId],
  );

  useEffect(() => {
    const highlights = useSchemaStore.getState().highlightedTables;
    const nextNodes = buildNodes(schema.tables, "", highlights);
    const nextEdges = buildEdges(schema.relationships);
    const laid = layoutWithDagre(nextNodes, nextEdges);
    const stored = readStoredPositions();
    setEdges(nextEdges);
    setNodes(
      laid.map((n) => ({
        ...n,
        position: stored[n.id] ?? n.position,
      })),
    );
    didFit.current = false;
  }, [schema, setNodes, setEdges]);

  useEffect(() => {
    if (nodes.length === 0) return;
    setNodes((nds) =>
      nds.map((n) => {
        const prev = n.data as TableNodeData;
        return {
          ...n,
          data: {
            table: prev.table,
            dimmed: Boolean(filter && !n.id.toLowerCase().includes(filter.toLowerCase())),
            highlighted: highlightedTables.some(
              (h) => h === n.id || h === (n.data as TableNodeData).table.name || n.id.endsWith(`.${h}`),
            ),
          },
        };
      }),
    );
  }, [filter, highlightedTables, nodes.length, setNodes]);

  useEffect(() => {
    if (nodes.length === 0 || didFit.current) return;
    const t = window.setTimeout(() => {
      fitView({ padding: 0.2, duration: 200 });
      didFit.current = true;
    }, 80);
    return () => window.clearTimeout(t);
  }, [nodes.length, fitView]);

  const resetLayout = useCallback(() => {
    localStorage.removeItem(POSITIONS_KEY);
    const highlights = useSchemaStore.getState().highlightedTables;
    const nextNodes = buildNodes(schema.tables, filter, highlights);
    const nextEdges = buildEdges(schema.relationships);
    const laid = layoutWithDagre(nextNodes, nextEdges);
    setEdges(nextEdges);
    setNodes(laid);
    didFit.current = false;
    window.setTimeout(() => fitView({ padding: 0.2, duration: 250 }), 80);
    toast.success("Layout reset to auto-arrange");
  }, [schema, filter, setNodes, setEdges, fitView]);

  const exportPng = useCallback(async () => {
    try {
      const vp = document.querySelector(".react-flow__viewport") as HTMLElement | null;
      if (!vp) {
        toast.error("Could not find diagram viewport.");
        return;
      }
      const dataUrl = await toPng(vp, { cacheBust: true, pixelRatio: 2, backgroundColor: "#f8f9fb" });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `schema-${new Date().toISOString().slice(0, 10)}.png`;
      a.click();
      toast.success("PNG exported");
    } catch {
      toast.error("PNG export failed");
    }
  }, []);

  const onNodeDragStop = useCallback(() => {
    writeStoredPositions(getNodes());
  }, [getNodes]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <SchemaToolbar
        filter={filter}
        onFilterChange={setFilter}
        onResetLayout={resetLayout}
        onExportPng={() => void exportPng()}
        highlightCount={highlightCount}
      />
      <div className="schema-map-light relative min-h-0 flex-1 rounded-xl border border-border bg-surface-0">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypes}
          fitView
          minZoom={0.15}
          maxZoom={1.5}
          onNodeClick={(_, n) => setSelectedId(n.id)}
          onPaneClick={() => setSelectedId(null)}
          onNodeDragStop={onNodeDragStop}
          defaultEdgeOptions={{ animated: true }}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#d1d5db" />
          <Controls showInteractive={false} />
          <MiniMap
            className="!bottom-3 !right-3 !rounded-lg !border !border-[#e4e7ec] !bg-[#f8f9fb]"
            pannable
            zoomable
            nodeStrokeWidth={2}
            maskColor="rgba(248, 249, 251, 0.85)"
          />
        </ReactFlow>
      </div>
      <TableDetailPanel table={selectedTable} accessToken={accessToken} onClose={() => setSelectedId(null)} />
    </div>
  );
}

interface Props {
  schema: SchemaData;
  accessToken: string | undefined;
}

export function SchemaMapExperience({ schema, accessToken }: Props) {
  return (
    <ReactFlowProvider>
      <SchemaCanvas schema={schema} accessToken={accessToken} />
    </ReactFlowProvider>
  );
}
