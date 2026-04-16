"use client";

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/store/chatStore";

interface Props {
  accessToken: string | undefined;
  className?: string;
}

export function QueryHistoryPanel({ accessToken, className }: Props) {
  const requestRunQuery = useChatStore((s) => s.requestRunQuery);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["queryHistory", accessToken],
    queryFn: () => api.query.history(accessToken!),
    enabled: !!accessToken,
  });

  return (
    <aside className={cn("flex flex-col rounded-xl border border-border bg-surface-1", className)} aria-label="Query history">
      <div className="border-b border-border px-3 py-2 text-small font-semibold text-text-primary">Recent queries</div>
      <div className="max-h-[min(60vh,28rem)] flex-1 overflow-y-auto p-2">
        {!accessToken ? (
          <p className="text-micro text-muted px-1">Sign in to see history.</p>
        ) : isLoading ? (
          <ul className="space-y-2 px-1" aria-busy="true" aria-live="polite">
            {[0, 1, 2].map((i) => (
              <li key={i}>
                <LoadingSkeleton className="h-11 w-full" />
              </li>
            ))}
          </ul>
        ) : isError ? (
          <p className="text-micro text-error px-1">Could not load history.</p>
        ) : !data?.length ? (
          <p className="text-micro text-muted px-1">
            No saved queries yet. Run a question in chat and it will show up here.
          </p>
        ) : (
          <ul className="space-y-1">
            {data.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  onClick={() => requestRunQuery(h.question)}
                  className="flex min-h-[44px] w-full flex-col justify-center rounded-lg px-2 py-2 text-left text-small text-text-secondary hover:bg-surface-2 focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <span className="line-clamp-2 text-text-primary">{h.question}</span>
                  <span className="text-micro text-muted mt-0.5 block">{new Date(h.createdAt).toLocaleString()}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
