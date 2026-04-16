import { useCallback, useState } from "react";

import { streamQuery } from "@/lib/api";
import type { AgentStep } from "@/lib/types";

interface State {
  loading: boolean;
  error: string | null;
  steps: AgentStep[];
}

export function useAgentStream() {
  const [state, setState] = useState<State>({ loading: false, error: null, steps: [] });

  const run = useCallback(async (question: string, options?: { conversationContext?: string }) => {
    setState({ loading: true, error: null, steps: [] });
    try {
      const { result, steps: finalSteps } = await streamQuery(question, (step) => {
        setState((prev) => {
          const idx = prev.steps.findIndex((s) => s.step === step.step);
          const next = [...prev.steps];
          if (idx >= 0) next[idx] = step;
          else next.push(step);
          return { ...prev, steps: next };
        });
      }, options);
      setState((prev) => ({
        ...prev,
        loading: false,
        steps: finalSteps.length > 0 ? finalSteps : prev.steps,
      }));
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Query failed. Please try again.";
      setState((prev) => ({ ...prev, loading: false, error: message }));
      return null;
    }
  }, []);

  return { ...state, run };
}
