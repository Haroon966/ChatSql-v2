"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, ChevronRight, Loader2 } from "lucide-react";

import type { AgentStep } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  steps: AgentStep[];
  className?: string;
  /** Shown in the panel header (e.g. live vs final). */
  title?: string;
}

function StepIcon({ status }: { status: AgentStep["status"] }) {
  if (status === "running" || status === "pending") {
    return (
      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-warning motion-reduce:animate-none" aria-hidden />
    );
  }
  if (status === "error") {
    return <AlertCircle className="h-4 w-4 shrink-0 text-error" aria-hidden />;
  }
  return <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden />;
}

function formatStepName(step: AgentStep["step"]) {
  return step.replace(/_/g, " ");
}

export function AgentStepsPanel({ steps, className, title = "Agent steps" }: Props) {
  const [open, setOpen] = useState(true);

  if (steps.length === 0) return null;

  return (
    <section className={cn("rounded-xl border border-border bg-surface-1", className)} aria-label={title}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-small font-semibold text-text-primary hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        aria-expanded={open}
      >
        <span>{title}</span>
        {open ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronRight className="h-4 w-4" aria-hidden />}
      </button>
      {open ? (
        <div className="space-y-2 border-t border-border px-3 py-3">
          {steps.map((s, idx) => (
            <div key={`${s.step}-${idx}`} className="flex gap-2 text-small">
              <StepIcon status={s.status} />
              <div className="min-w-0 flex-1">
                <div className="font-medium capitalize text-text-primary">{formatStepName(s.step)}</div>
                <div className="whitespace-pre-line text-text-secondary">
                  {s.detail?.trim() ? s.detail : "No detail for this step."}
                </div>
                {typeof s.durationMs === "number" ? (
                  <div className="text-micro text-muted mt-0.5">{(s.durationMs / 1000).toFixed(1)}s</div>
                ) : null}
                {s.step === "generate_sql" && s.sql ? (
                  <pre
                    className="mt-2 max-h-48 overflow-auto rounded-lg bg-surface-0 p-2 text-micro text-text-primary ring-1 ring-border"
                    tabIndex={0}
                  >
                    <code>{s.sql}</code>
                  </pre>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
