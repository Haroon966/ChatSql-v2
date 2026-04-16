import dagre from "@dagrejs/dagre";
import type { Edge, Node } from "@xyflow/react";

export const SCHEMA_NODE_WIDTH = 280;

export function tableNodeHeight(columnCount: number) {
  return 44 + columnCount * 26 + 12;
}

export function layoutWithDagre<T extends Record<string, unknown> = Record<string, unknown>>(
  nodes: Node<T>[],
  edges: Edge[],
): Node<T>[] {
  if (nodes.length === 0) return nodes;

  const g = new dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "LR", nodesep: 64, ranksep: 120, marginx: 24, marginy: 24 });

  nodes.forEach((n) => {
    const w = typeof n.style?.width === "number" ? n.style.width : SCHEMA_NODE_WIDTH;
    const h = typeof n.style?.height === "number" ? n.style.height : tableNodeHeight(4);
    g.setNode(n.id, { width: w, height: h });
  });

  edges.forEach((e) => {
    g.setEdge(e.source, e.target);
  });

  dagre.layout(g);

  return nodes.map((n) => {
    const pos = g.node(n.id);
    const w = typeof n.style?.width === "number" ? n.style.width : SCHEMA_NODE_WIDTH;
    const h = typeof n.style?.height === "number" ? n.style.height : tableNodeHeight(4);
    return {
      ...n,
      position: { x: pos.x - w / 2, y: pos.y - h / 2 },
    };
  });
}
