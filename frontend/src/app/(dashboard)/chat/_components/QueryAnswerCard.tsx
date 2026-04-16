"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, ScrollText, ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";

import { AgentStepsPanel } from "@/app/(dashboard)/chat/_components/AgentStepsPanel";
import { ResultChart } from "@/app/(dashboard)/chat/_components/ResultChart";
import { ResultTable } from "@/app/(dashboard)/chat/_components/ResultTable";
import { SqlQueryBlock } from "@/app/(dashboard)/chat/_components/SqlQueryBlock";
import { ChatMarkdown } from "@/components/ChatMarkdown";
import { api } from "@/lib/api";
import { REPORT_DRAFT_STORAGE_KEY } from "@/lib/constants";
import type { AgentStep, QueryResult } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  result: QueryResult;
  steps?: AgentStep[];
  accessToken: string | undefined;
  userRole?: "admin" | "viewer";
  /** When true, hides the footer COPY control (e.g. when message hover toolbar provides copy). */
  hideCopyInFooter?: boolean;
  className?: string;
}

export function QueryAnswerCard({
  result,
  steps,
  accessToken,
  userRole,
  hideCopyInFooter,
  className,
}: Props) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<1 | -1 | null>(null);

  async function copyAnswer() {
    try {
      await navigator.clipboard.writeText(`${result.answer}\n\nSQL:\n${result.sql}`);
      toast.success("Copied answer and SQL");
    } catch {
      toast.error("Could not copy to clipboard");
    }
  }

  async function onFeedback(value: 1 | -1) {
    if (!accessToken) {
      toast.error("Sign in again to send feedback.");
      return;
    }
    try {
      await api.query.feedback(accessToken, result.questionId, value);
      setFeedback(value);
      toast.success("Feedback saved");
    } catch {
      toast.error("Could not save feedback");
    }
  }

  const rowCount = result.rows?.length ?? 0;

  return (
    <article className={cn("space-y-3", className)}>
      {steps && steps.length > 0 ? <AgentStepsPanel steps={steps} /> : null}

      <div className="overflow-hidden rounded-2xl rounded-tl-md border border-border bg-surface-1 shadow-sm">
        <div className="space-y-3 px-4 pb-4 pt-4">
          <ChatMarkdown content={result.answer} />

          {result.sql.trim() ? <SqlQueryBlock sql={result.sql} /> : null}

          {result.chartType !== "table" ? <ResultChart result={result} /> : null}

          {result.chartType === "table" && result.rows.length === 0 && result.columns.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface-2/80 px-4 py-6 text-center text-small text-text-secondary">
              <p className="font-medium text-text-primary">No tabular result</p>
              <p className="mt-1">The assistant answered in text only.</p>
            </div>
          ) : result.rows.length > 0 || result.columns.length > 0 ? (
            <>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(62,203,122,0.25)] bg-[rgba(62,203,122,0.1)] px-3 py-1 font-mono text-[10px] font-medium text-[#3ecb7a]">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                  <polyline points="20,6 9,17 4,12" />
                </svg>
                {rowCount} row{rowCount !== 1 ? "s" : ""} returned
              </div>
              <ResultTable rows={result.rows} columns={result.columns} />
            </>
          ) : null}
        </div>

        <div className="group/msg flex flex-wrap items-center gap-1 border-t border-border bg-surface-2/30 px-3 py-2.5">
          {userRole === "admin" && result.sql.trim() ? (
            <button
              type="button"
              onClick={() => {
                try {
                  sessionStorage.setItem(
                    REPORT_DRAFT_STORAGE_KEY,
                    JSON.stringify({ queryText: result.question, sql: result.sql }),
                  );
                  router.push("/reports?new=1");
                  toast.success("Opening Reports — finish saving there.");
                } catch {
                  toast.error("Could not start save flow");
                }
              }}
              className="inline-flex items-center gap-1 rounded-md border border-transparent px-2 py-1 font-mono text-[10px] text-text-muted transition-colors hover:border-border hover:bg-surface-2 hover:text-text-primary"
            >
              <ScrollText className="h-3 w-3" aria-hidden />
              SAVE
            </button>
          ) : null}
          {!hideCopyInFooter ? (
            <button
              type="button"
              onClick={copyAnswer}
              className="inline-flex items-center gap-1 rounded-md border border-transparent px-2 py-1 font-mono text-[10px] text-text-muted transition-colors hover:border-border hover:bg-surface-2 hover:text-text-primary"
            >
              <Copy className="h-3 w-3" aria-hidden />
              COPY
            </button>
          ) : null}
          <div className="ml-auto flex items-center gap-0.5">
            <button
              type="button"
              disabled={feedback !== null}
              aria-label="Thumbs up"
              onClick={() => onFeedback(1)}
              className={cn(
                "rounded-lg p-2 text-text-muted hover:bg-surface-2 hover:text-text-primary focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-40",
                feedback === 1 && "bg-[var(--ember-dim)] text-brand-500",
              )}
            >
              <ThumbsUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={feedback !== null}
              aria-label="Thumbs down"
              onClick={() => onFeedback(-1)}
              className={cn(
                "rounded-lg p-2 text-text-muted hover:bg-surface-2 hover:text-text-primary focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-40",
                feedback === -1 && "bg-error/10 text-error",
              )}
            >
              <ThumbsDown className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
