"use client";

import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { Download, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { api, downloadTrainingExport } from "@/lib/api";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import type { TrainingCandidate } from "@/lib/types";

const PAGE_SIZE = 25;

export function TrainingPageClient() {
  const qc = useQueryClient();
  const { data: session, status } = useSession();
  const accessToken = session?.accessToken;
  const isAdmin = session?.user?.role === "admin";

  const [feedbackFilter, setFeedbackFilter] = useState<"any" | "down" | "up">("down");
  const [unpromotedOnly, setUnpromotedOnly] = useState(true);
  const [offset, setOffset] = useState(0);

  const feedbackParam = useMemo(() => {
    if (feedbackFilter === "down") return -1 as const;
    if (feedbackFilter === "up") return 1 as const;
    return undefined;
  }, [feedbackFilter]);

  const queryKey = useMemo(
    () => ["trainingCandidates", accessToken, feedbackFilter, unpromotedOnly, offset] as const,
    [accessToken, feedbackFilter, unpromotedOnly, offset],
  );

  const listQuery = useQuery({
    queryKey,
    queryFn: () =>
      api.query.trainingCandidates(accessToken!, {
        feedback: feedbackParam,
        unpromotedOnly,
        limit: PAGE_SIZE,
        offset,
      }),
    enabled: !!accessToken && isAdmin,
  });

  const promoteMutation = useMutation({
    mutationFn: (payload: { historyId: string; sql: string }) =>
      api.query.trainingPromote(accessToken!, payload),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["trainingCandidates"] });
      toast.success("Promoted to Vanna — this question/SQL pair is now in the embedding index.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const onExport = useCallback(async () => {
    if (!accessToken) return;
    try {
      await downloadTrainingExport(accessToken, {
        feedback: feedbackParam,
        unpromotedOnly,
      });
      toast.success("Download started.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    }
  }, [accessToken, feedbackParam, unpromotedOnly]);

  const onPromote = useCallback(
    (row: TrainingCandidate, sql: string) => {
      if (!accessToken) return;
      promoteMutation.mutate({ historyId: row.id, sql });
    },
    [accessToken, promoteMutation],
  );

  if (status === "loading") {
    return <p className="text-small text-muted">Loading session…</p>;
  }

  if (!accessToken) {
    return <p className="text-small text-muted">Sign in to continue.</p>;
  }

  if (!isAdmin) {
    return (
      <div className="rounded-xl border border-border bg-surface-1 p-6">
        <h1 className="text-headline text-text-primary">SQL training</h1>
        <p className="text-small text-text-secondary mt-2">
          Only administrators can review feedback and promote corrected SQL into Vanna.
        </p>
      </div>
    );
  }

  const total = listQuery.data?.total ?? 0;
  const items = listQuery.data?.items ?? [];
  const pageStart = total === 0 ? 0 : offset + 1;
  const pageEnd = offset + items.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-headline text-text-primary">SQL training</h1>
          <p className="text-small text-text-secondary mt-1 max-w-2xl">
            Review queries with thumbs up or down, fix the SQL if needed, then promote pairs into Vanna so similar
            questions rank better over time. Optional: set{" "}
            <code className="rounded bg-code-bg px-1 py-0.5 font-mono text-[11px]">VANNA_TRAINING_PAIRS_PATH</code> on
            the API to also append pairs to a JSON file.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onExport()}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg border border-border bg-surface-1 px-4 py-2 text-small font-medium text-text-primary hover:bg-surface-2 focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Download className="h-4 w-4" aria-hidden />
          Export JSON
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-surface-1 px-4 py-3">
        <label className="flex items-center gap-2 text-small text-text-secondary">
          <span className="text-text-primary">Feedback</span>
          <select
            value={feedbackFilter}
            onChange={(e) => {
              setOffset(0);
              setFeedbackFilter(e.target.value as "any" | "down" | "up");
            }}
            className="rounded-lg border border-border bg-surface-0 px-2 py-1.5 text-small text-text-primary"
          >
            <option value="down">Thumbs down</option>
            <option value="up">Thumbs up</option>
            <option value="any">Any</option>
          </select>
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-small text-text-secondary">
          <input
            type="checkbox"
            checked={unpromotedOnly}
            onChange={(e) => {
              setOffset(0);
              setUnpromotedOnly(e.target.checked);
            }}
            className="rounded border-border"
          />
          Hide already promoted
        </label>
      </div>

      {listQuery.isLoading ? (
        <LoadingSkeleton className="h-48 w-full" />
      ) : listQuery.isError ? (
        <p className="text-small text-error">{(listQuery.error as Error).message}</p>
      ) : !items.length ? (
        <p className="text-small text-text-muted">No rows match these filters.</p>
      ) : (
        <>
          <p className="text-small text-text-muted">
            Showing {pageStart}–{pageEnd} of {total}
          </p>
          <ul className="space-y-4">
            {items.map((row) => (
              <TrainingRowCard
                key={row.id}
                row={row}
                busy={promoteMutation.isPending}
                onPromote={(sql) => onPromote(row, sql)}
              />
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
              className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-small font-medium text-text-primary disabled:opacity-40 hover:bg-surface-2"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={offset + PAGE_SIZE >= total}
              onClick={() => setOffset((o) => o + PAGE_SIZE)}
              className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-small font-medium text-text-primary disabled:opacity-40 hover:bg-surface-2"
            >
              Next
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function TrainingRowCard({
  row,
  busy,
  onPromote,
}: {
  row: TrainingCandidate;
  busy: boolean;
  onPromote: (sql: string) => void;
}) {
  const [sqlDraft, setSqlDraft] = useState(row.sql);

  return (
    <li className="rounded-xl border border-border bg-surface-1 p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
        <div className="min-w-0 flex-1">
          <p className="text-small font-medium text-text-primary">{row.question}</p>
          <p className="mt-1 font-mono text-[11px] text-text-muted">
            {row.userEmail} · {row.createdAt}
            {row.feedback === -1 ? " · thumbs down" : " · thumbs up"}
            {row.promotedAt ? ` · promoted ${row.promotedAt}` : ""}
          </p>
        </div>
      </div>
      <label className="mt-3 block text-[11px] font-semibold uppercase tracking-wide text-text-muted">SQL</label>
      <textarea
        value={sqlDraft}
        onChange={(e) => setSqlDraft(e.target.value)}
        rows={5}
        className="mt-1 w-full resize-y rounded-lg border border-border bg-code-bg p-3 font-mono text-[13px] text-text-primary focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500"
        spellCheck={false}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || !sqlDraft.trim()}
          onClick={() => onPromote(sqlDraft.trim())}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-small font-medium text-white hover:bg-brand-700 disabled:opacity-40 focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Sparkles className="h-4 w-4" aria-hidden />
          Promote to Vanna
        </button>
        <button
          type="button"
          onClick={() => setSqlDraft(row.sql)}
          className="rounded-lg border border-border px-3 py-2 text-small text-text-secondary hover:bg-surface-2"
        >
          Reset SQL
        </button>
      </div>
    </li>
  );
}
