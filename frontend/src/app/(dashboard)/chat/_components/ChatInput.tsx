"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  type MutableRefObject,
  type Ref,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { History, LayoutGrid, Send, Table2, Zap } from "lucide-react";
import { toast } from "sonner";

import { ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

export interface ChatInputProps {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  /** When true, shows sending state and marks the composer as busy for assistive tech. */
  busy?: boolean;
  className?: string;
}

function mergeRefs<T>(...refs: (Ref<T> | undefined)[]) {
  return (node: T | null) => {
    refs.forEach((r) => {
      if (!r) return;
      if (typeof r === "function") (r as (n: T | null) => void)(node);
      else (r as MutableRefObject<T | null>).current = node;
    });
  };
}

export const ChatInput = forwardRef<HTMLTextAreaElement, ChatInputProps>(function ChatInput(
  { value, onChange, onSubmit, disabled, busy, className },
  forwardedRef,
) {
  const innerRef = useRef<HTMLTextAreaElement>(null);
  const setRefs = mergeRefs(innerRef, forwardedRef);
  const router = useRouter();

  const resize = useCallback(() => {
    const el = innerRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, []);

  useEffect(() => {
    resize();
  }, [value, resize]);

  const locked = disabled || busy;

  return (
    <div className={cn("relative z-[5]", className)} aria-busy={busy ? true : undefined}>
      <div className="mx-auto max-w-[860px] overflow-hidden rounded-2xl border border-border bg-surface-1 shadow-[var(--shadow)] transition-[box-shadow,border-color] focus-within:border-brand-500 focus-within:shadow-[0_4px_32px_rgba(240,78,35,0.25),0_0_0_1px_rgba(240,78,35,0.2)]">
        <div className="border-b border-border bg-surface-2/40 px-2.5 py-2">
          <div className="flex flex-wrap items-center gap-1">
            <Link
              href={ROUTES.schema}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-text-secondary transition-colors hover:border-border hover:bg-surface-1 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1"
            >
              <LayoutGrid className="h-3 w-3 shrink-0 text-brand-500" strokeWidth={2.25} aria-hidden />
              Schema map
            </Link>
            <span className="hidden h-4 w-px bg-border sm:block" aria-hidden />
            <button
              type="button"
              onClick={() =>
                toast.message("Query history", { description: "Open the left sidebar to re-run a recent question." })
              }
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-text-secondary transition-colors hover:border-border hover:bg-surface-1 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1"
            >
              <History className="h-3 w-3 shrink-0" strokeWidth={2.25} aria-hidden />
              History
            </button>
            <button
              type="button"
              onClick={() => void router.push(ROUTES.schema)}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-text-secondary transition-colors hover:border-border hover:bg-surface-1 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1"
            >
              <Table2 className="h-3 w-3 shrink-0" strokeWidth={2.25} aria-hidden />
              Browse tables
            </button>
            <button
              type="button"
              onClick={() => toast.success("Optimization hints are on for this session.")}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-text-secondary transition-colors hover:border-border hover:bg-surface-1 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1"
            >
              <Zap className="h-3 w-3 shrink-0 text-[var(--golden)]" strokeWidth={2.25} aria-hidden />
              Optimize
            </button>
          </div>
        </div>
        <div className="flex items-end gap-3 px-3.5 pb-3.5 pt-3">
          <textarea
            ref={setRefs}
            rows={1}
            value={value}
            disabled={locked}
            placeholder="Ask in plain English, e.g. “Top 10 customers by revenue last quarter”"
            className="min-h-[24px] max-h-[160px] w-full flex-1 resize-none bg-transparent font-display text-[15px] leading-relaxed text-text-primary outline-none placeholder:text-text-muted disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="Question"
            aria-describedby="chat-input-hint"
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (!locked && value.trim().length >= 3) onSubmit();
              }
            }}
          />
          <button
            type="button"
            disabled={locked || value.trim().length < 3}
            onClick={onSubmit}
            title="Send question"
            aria-label={busy ? "Sending question" : "Send question"}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-white shadow-[0_2px_12px_rgba(240,78,35,0.25)] transition hover:bg-brand-600 hover:shadow-[0_4px_20px_rgba(240,78,35,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1 enabled:motion-safe:hover:scale-[1.02] disabled:cursor-not-allowed disabled:bg-surface-3 disabled:shadow-none"
          >
            {busy ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden />
            ) : (
              <Send className="h-[16px] w-[16px]" strokeWidth={2.5} aria-hidden />
            )}
          </button>
        </div>
      </div>
      <p id="chat-input-hint" className="mt-2 text-center text-small text-text-muted">
        {busy ? "Sending your question…" : "Press Enter to run · Shift+Enter for a new line"}
      </p>
    </div>
  );
});
