import type { AgentStep } from "@/lib/types";

const STEP_ORDER: AgentStep["step"][] = [
  "understand_question",
  "find_relevant_tables",
  "generate_sql",
  "validate_sql",
  "execute_sql",
  "format_response",
  "generate_visualization",
];

export function mergeAgentStep(prev: AgentStep[], incoming: AgentStep): AgentStep[] {
  const map = new Map(prev.map((s) => [s.step, s]));
  map.set(incoming.step, incoming);
  return STEP_ORDER.filter((name) => map.has(name)).map((name) => map.get(name)!);
}

/** Fold a full server step list into canonical pipeline order (dedupes retries on same step id). */
export function mergeAgentStepsList(steps: AgentStep[]): AgentStep[] {
  return steps.reduce((acc, s) => mergeAgentStep(acc, s), [] as AgentStep[]);
}
