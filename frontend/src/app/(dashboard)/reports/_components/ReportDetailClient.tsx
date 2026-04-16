"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { ArrowLeft, FileDown, FileSpreadsheet, Play } from "lucide-react";
import { toast } from "sonner";

import { ResultChart } from "@/app/(dashboard)/chat/_components/ResultChart";
import { ResultTable } from "@/app/(dashboard)/chat/_components/ResultTable";
import { api } from "@/lib/api";
import { ROUTES } from "@/lib/constants";
import { downloadReportPdf, downloadReportXlsx } from "@/lib/reportExport";
import type { ReportDetail, ReportResult } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  reportId: string;
  className?: string;
}

export function ReportDetailClient({ reportId, className }: Props) {
  const qc = useQueryClient();
  const { data: session, status } = useSession();
  const accessToken = session?.accessToken;
  const isAdmin = session?.user?.role === "admin";

  const detailQuery = useQuery({
    queryKey: ["report", accessToken, reportId],
    enabled: Boolean(accessToken && reportId),
    queryFn: () => api.reports.get(accessToken!, reportId),
  });

  const [liveResult, setLiveResult] = useState<ReportResult | null>(null);

  useEffect(() => {
    setLiveResult(null);
  }, [reportId]);

  const displayResult = liveResult ?? detailQuery.data?.lastResult ?? null;

  const runMutation = useMutation({
    mutationFn: () => api.reports.run(accessToken!, reportId),
    onSuccess: async (r) => {
      setLiveResult(r);
      await qc.invalidateQueries({ queryKey: ["report", accessToken, reportId] });
      await qc.invalidateQueries({ queryKey: ["reports", accessToken] });
      toast.success(`Run complete (${r.rowCount} rows)`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const exportPdf = useCallback(async () => {
    if (!displayResult || !detailQuery.data) {
      toast.error("Run the report first to export.");
      return;
    }
    try {
      await downloadReportPdf({
        reportName: detailQuery.data.name,
        ranAtLabel: `Run: ${new Date(displayResult.ranAt).toLocaleString()}`,
        result: displayResult,
      });
      toast.success("PDF downloaded");
    } catch {
      toast.error("PDF export failed");
    }
  }, [displayResult, detailQuery.data]);

  const exportXlsx = useCallback(() => {
    if (!displayResult || !detailQuery.data) {
      toast.error("Run the report first to export.");
      return;
    }
    try {
      downloadReportXlsx({ reportName: detailQuery.data.name, result: displayResult });
      toast.success("Excel downloaded");
    } catch {
      toast.error("Excel export failed");
    }
  }, [displayResult, detailQuery.data]);

  if (status === "loading" || !accessToken) {
    return <p className="text-small text-muted">Loading…</p>;
  }

  if (detailQuery.isError) {
    return (
      <div className="rounded-xl border border-border bg-surface-1 p-4">
        <p className="text-small text-error">{detailQuery.error.message}</p>
        <Link href={ROUTES.reports} className="mt-3 inline-block text-small text-brand-600 hover:underline">
          Back to reports
        </Link>
      </div>
    );
  }

  if (detailQuery.isLoading || !detailQuery.data) {
    return <p className="text-small text-muted">Loading report…</p>;
  }

  const d: ReportDetail = detailQuery.data;

  return (
    <div className={cn("space-y-6", className)}>
      <div>
        <Link
          href={ROUTES.reports}
          className="inline-flex items-center gap-1 text-small text-brand-600 hover:underline focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500 rounded"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          All reports
        </Link>
        <h1 className="text-headline text-text-primary mt-3">{d.name}</h1>
        {d.description ? <p className="text-body text-text-secondary mt-2">{d.description}</p> : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => runMutation.mutate()}
          disabled={runMutation.isPending}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-small font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          <Play className="h-4 w-4" aria-hidden />
          {runMutation.isPending ? "Running…" : "Run now"}
        </button>
        <button
          type="button"
          onClick={() => void exportPdf()}
          disabled={!displayResult}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface-0 px-4 py-2 text-small font-medium text-text-secondary hover:bg-surface-1 disabled:opacity-50"
        >
          <FileDown className="h-4 w-4" aria-hidden />
          Export PDF
        </button>
        <button
          type="button"
          onClick={exportXlsx}
          disabled={!displayResult}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface-0 px-4 py-2 text-small font-medium text-text-secondary hover:bg-surface-1 disabled:opacity-50"
        >
          <FileSpreadsheet className="h-4 w-4" aria-hidden />
          Export Excel
        </button>
      </div>

      {isAdmin ? (
        <details className="rounded-xl border border-border bg-surface-1 p-3">
          <summary className="cursor-pointer text-small font-medium text-text-secondary">SQL (admin)</summary>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-0 p-3 font-mono text-micro text-text-primary">
            {d.sql}
          </pre>
        </details>
      ) : null}

      <section aria-labelledby="history-heading">
        <h2 id="history-heading" className="text-title text-text-primary">
          Last runs
        </h2>
        {d.runHistory.length === 0 ? (
          <p className="text-small text-muted mt-2">No runs yet.</p>
        ) : (
          <ol className="mt-3 space-y-2">
            {d.runHistory.map((h) => (
              <li
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-0 px-3 py-2 text-small"
              >
                <span className="text-text-secondary">{new Date(h.ranAt).toLocaleString()}</span>
                <span className="font-medium text-text-primary">{h.rowCount.toLocaleString()} rows</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {displayResult ? (
        <section className="space-y-4" aria-labelledby="results-heading">
          <h2 id="results-heading" className="text-title text-text-primary">
            Latest results
          </h2>
          <p className="text-body text-text-primary">{displayResult.summary}</p>
          {displayResult.chartType !== "table" ? <ResultChart result={displayResult} /> : null}
          <ResultTable rows={displayResult.rows} columns={displayResult.columns} />
        </section>
      ) : (
        <p className="text-small text-muted">Run the report to see results, charts, and exports.</p>
      )}
    </div>
  );
}
