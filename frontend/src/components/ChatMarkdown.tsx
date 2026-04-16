"use client";

/**
 * Assistant answers are Markdown (GFM) with optional `mermaid` fenced blocks.
 * Keep aligned with backend `agent/answer_prompts.py` (FORMAT_RESPONSE_SYSTEM).
 */

import { useEffect, useId, useRef, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import mermaid from "mermaid";

import { useAppTheme } from "@/components/ThemeProvider";
import { cn } from "@/lib/utils";

function MermaidBlock({ chart }: { chart: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const baseId = useId().replace(/:/g, "");
  const { theme, mounted } = useAppTheme();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!mounted) return;
    const el = containerRef.current;
    if (!el) return;

    setError(null);
    el.replaceChildren();

    const run = async () => {
      try {
        mermaid.initialize({
          startOnLoad: false,
          theme: theme === "dark" ? "dark" : "default",
          securityLevel: "strict",
        });
        const uniqueId = `mm-${baseId}-${Math.random().toString(36).slice(2, 11)}`;
        const { svg } = await mermaid.render(uniqueId, chart);
        el.innerHTML = svg;
      } catch (e) {
        el.replaceChildren();
        const msg = e instanceof Error ? e.message : "Could not render diagram";
        setError(msg);
      }
    };

    void run();
  }, [chart, theme, mounted, baseId]);

  return (
    <div className="my-3 space-y-2">
      {error ? (
        <div className="rounded-xl border border-error/40 bg-error/10 px-3 py-2 text-small text-error">
          {error}
        </div>
      ) : null}
      <div
        ref={containerRef}
        className={cn(
          "overflow-x-auto rounded-xl border border-border bg-surface-2/50 p-4 [&_svg]:max-h-[min(480px,70vh)] [&_svg]:max-w-full",
          !mounted && "min-h-[120px] animate-pulse",
          error && "hidden",
        )}
        role={error ? undefined : "img"}
        aria-label={error ? undefined : "Mermaid diagram"}
        aria-hidden={!mounted || Boolean(error)}
      />
    </div>
  );
}

const chatMarkdownComponents: Components = {
    pre({ children }) {
      return <>{children}</>;
    },
    code({ className, children, ...rest }) {
      const codeText = String(children).replace(/\n$/, "");
      const match = /language-(\w+)/.exec(className || "");
      const lang = match?.[1];

      if (lang === "mermaid") {
        return <MermaidBlock chart={codeText} />;
      }

      const isBlock = Boolean(match) || codeText.includes("\n");

      if (isBlock) {
        return (
          <pre className="my-2 overflow-x-auto rounded-xl border border-border bg-[var(--code-bg)] px-3 py-2.5">
            <code
              className={cn("font-mono text-[13px] leading-relaxed text-text-primary", className)}
              {...rest}
            >
              {codeText}
            </code>
          </pre>
        );
      }

      return (
        <code
          className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[13px] text-text-primary"
          {...rest}
        >
          {children}
        </code>
      );
    },
    p({ children }) {
      return <p className="mb-3 last:mb-0 [&:first-child]:mt-0">{children}</p>;
    },
    ul({ children }) {
      return <ul className="mb-3 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>;
    },
    ol({ children }) {
      return <ol className="mb-3 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>;
    },
    li({ children }) {
      return <li className="leading-relaxed">{children}</li>;
    },
    a({ href, children }) {
      return (
        <a
          href={href}
          className="font-medium text-brand-500 underline decoration-brand-500/40 underline-offset-2 hover:decoration-brand-500"
          target="_blank"
          rel="noopener noreferrer"
        >
          {children}
        </a>
      );
    },
    strong({ children }) {
      return <strong className="font-semibold text-text-primary">{children}</strong>;
    },
    h1({ children }) {
      return <h3 className="mb-2 mt-4 text-lg font-semibold text-text-primary first:mt-0">{children}</h3>;
    },
    h2({ children }) {
      return <h3 className="mb-2 mt-4 text-lg font-semibold text-text-primary first:mt-0">{children}</h3>;
    },
    h3({ children }) {
      return <h4 className="mb-2 mt-3 text-base font-semibold text-text-primary first:mt-0">{children}</h4>;
    },
    blockquote({ children }) {
      return (
        <blockquote className="my-3 border-l-2 border-brand-500/50 pl-3 text-text-secondary">{children}</blockquote>
      );
    },
    hr() {
      return <hr className="my-4 border-border" />;
    },
    table({ children }) {
      return (
        <div className="my-3 overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[280px] border-collapse text-left text-[14px] text-text-primary">
            {children}
          </table>
        </div>
      );
    },
    thead({ children }) {
      return <thead className="bg-surface-2">{children}</thead>;
    },
    tbody({ children }) {
      return <tbody>{children}</tbody>;
    },
    tr({ children }) {
      return <tr className="border-b border-border last:border-b-0">{children}</tr>;
    },
    th({ children }) {
      return <th className="px-3 py-2 font-semibold">{children}</th>;
    },
    td({ children }) {
      return <td className="px-3 py-2">{children}</td>;
    },
};

interface ChatMarkdownProps {
  content: string;
  className?: string;
}

export function ChatMarkdown({ content, className }: ChatMarkdownProps) {
  return (
    <div className={cn("text-[15px] font-normal leading-relaxed text-text-primary", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={chatMarkdownComponents}>
        {content}
      </ReactMarkdown>
    </div>
  );
}
