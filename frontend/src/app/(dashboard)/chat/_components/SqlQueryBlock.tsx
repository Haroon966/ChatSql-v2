"use client";

import type { ReactNode } from "react";
import { Fragment, useCallback, useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";

const SQL_KEYWORD =
  /\b(?:SELECT|DISTINCT|FROM|WHERE|AND|OR|NOT|IN|LIKE|ILIKE|BETWEEN|IS|NULL|TRUE|FALSE|JOIN|INNER|LEFT|RIGHT|FULL|OUTER|CROSS|ON|AS|COUNT|SUM|AVG|MAX|MIN|COALESCE|CAST|GROUP|BY|ORDER|HAVING|LIMIT|OFFSET|UNION|ALL|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|INDEX|DROP|ALTER|CASE|WHEN|THEN|ELSE|END|WITH|RECURSIVE|DESC|ASC|PRIMARY|KEY|FOREIGN|REFERENCES|CONSTRAINT|DEFAULT|CHECK|EXISTS|OVER|PARTITION|ROW_NUMBER|RANK|DENSE_RANK|WINDOW|RETURNING|INTERVAL|DATE_TRUNC|EXTRACT)\b/gi;

const STRING_RE = /('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/g;
const NUMBER_RE = /\b\d+\.?\d*\b/g;

/** Split `line` into segments and wrap strings / numbers / keywords for display. */
function highlightSqlLine(line: string, lineIndex: number): ReactNode[] {
  const out: ReactNode[] = [];
  let part = 0;
  const kid = () => `${lineIndex}-${part++}`;

  const applyKeywords = (chunk: string): ReactNode[] => {
    const parts: ReactNode[] = [];
    let last = 0;
    let m: RegExpExecArray | null;
    const re = new RegExp(SQL_KEYWORD.source, SQL_KEYWORD.flags);
    while ((m = re.exec(chunk)) !== null) {
      if (m.index > last) {
        parts.push(<Fragment key={kid()}>{chunk.slice(last, m.index)}</Fragment>);
      }
      parts.push(
        <span key={kid()} className="font-medium text-[#7eb8e0]">
          {m[0]}
        </span>,
      );
      last = re.lastIndex;
    }
    if (last < chunk.length) {
      parts.push(<Fragment key={kid()}>{chunk.slice(last)}</Fragment>);
    }
    return parts;
  };

  let last = 0;
  let m: RegExpExecArray | null;
  const strRe = new RegExp(STRING_RE.source, STRING_RE.flags);
  while ((m = strRe.exec(line)) !== null) {
    if (m.index > last) {
      const mid = line.slice(last, m.index);
      const numRe = new RegExp(NUMBER_RE.source, NUMBER_RE.flags);
      let nLast = 0;
      let n: RegExpExecArray | null;
      while ((n = numRe.exec(mid)) !== null) {
        if (n.index > nLast) {
          out.push(...applyKeywords(mid.slice(nLast, n.index)));
        }
        out.push(
          <span key={kid()} className="text-[#c4a5e8]">
            {n[0]}
          </span>,
        );
        nLast = numRe.lastIndex;
      }
      if (nLast < mid.length) {
        out.push(...applyKeywords(mid.slice(nLast)));
      }
    }
    out.push(
      <span key={kid()} className="text-[#e8a090]">
        {m[0]}
      </span>,
    );
    last = strRe.lastIndex;
  }

  if (last < line.length) {
    const mid = line.slice(last);
    const numRe = new RegExp(NUMBER_RE.source, NUMBER_RE.flags);
    let nLast = 0;
    let n: RegExpExecArray | null;
    while ((n = numRe.exec(mid)) !== null) {
      if (n.index > nLast) {
        out.push(...applyKeywords(mid.slice(nLast, n.index)));
      }
      out.push(
        <span key={kid()} className="text-[#c4a5e8]">
          {n[0]}
        </span>,
      );
      nLast = numRe.lastIndex;
    }
    if (nLast < mid.length) {
      out.push(...applyKeywords(mid.slice(nLast)));
    }
  }

  return out.length > 0 ? out : [line];
}

interface Props {
  sql: string;
  className?: string;
}

export function SqlQueryBlock({ sql, className }: Props) {
  const trimmed = sql.trim();
  const [copied, setCopied] = useState(false);

  const lines = useMemo(() => trimmed.split(/\n/), [trimmed]);
  const lineCount = lines.length;

  const onCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopied(true);
      toast.success("SQL copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy");
    }
  }, [trimmed]);

  if (!trimmed) return null;

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-border/80 bg-[var(--code-bg)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_4px_24px_rgba(0,0,0,0.12)]",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-gradient-to-r from-[rgba(240,78,35,0.1)] to-transparent px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-brand-500 shadow-[0_0_8px_rgba(240,78,35,0.45)]"
            aria-hidden
          />
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-500">
            SQL Query
          </span>
          <span className="hidden font-mono text-[10px] text-white/35 sm:inline">
            · {lineCount} line{lineCount !== 1 ? "s" : ""}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void onCopy()}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5 font-mono text-[10px] font-medium text-[#b8b5ac] transition-colors hover:border-white/[0.12] hover:bg-white/[0.08] hover:text-[#f0ede4] focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500/50",
            copied && "border-[rgba(62,203,122,0.35)] bg-[rgba(62,203,122,0.12)] text-[#3ecb7a]",
          )}
        >
          {copied ? <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden /> : <Copy className="h-3 w-3" strokeWidth={2.5} aria-hidden />}
          {copied ? "COPIED" : "COPY"}
        </button>
      </div>

      <div
        className={cn(
          "max-h-[min(22rem,55vh)] overflow-auto",
          "[scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.15)_transparent]",
          "[&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar]:w-2",
          "[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/[0.12] [&::-webkit-scrollbar-thumb]:hover:bg-white/[0.2]",
        )}
      >
        <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-0 font-mono text-[12px] leading-[1.75]">
          {lines.map((line, i) => {
            const highlighted = highlightSqlLine(line, i);
            return (
              <Fragment key={i}>
                <div
                  className="select-none border-r border-white/[0.06] py-0.5 pr-3 pl-3.5 text-right tabular-nums text-[#5c5c56]"
                  aria-hidden
                >
                  {i + 1}
                </div>
                <code className="block min-w-0 overflow-x-auto py-0.5 pr-4 text-[#e8e6df]">
                  {highlighted.length ? highlighted : "\u00a0"}
                </code>
              </Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}
