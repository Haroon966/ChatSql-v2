"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ResultTable } from "@/app/(dashboard)/chat/_components/ResultTable";
import { api } from "@/lib/api";
import { REPORT_DRAFT_STORAGE_KEY } from "@/lib/constants";
import type { ColumnMeta, Report } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onClose: () => void;
  accessToken: string;
  onCreated: (id: string) => void;
  className?: string;
}

export function ReportNewPanel({ open, onClose, accessToken, onCreated, className }: Props) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [queryText, setQueryText] = useState("");
  const [sql, setSql] = useState("");
  const [schedule, setSchedule] = useState<Report["schedule"]>("manual");
  const [previewRows, setPreviewRows] = useState<Record<string, unknown>[] | null>(null);
  const [previewCols, setPreviewCols] = useState<ColumnMeta[]>([]);

  useEffect(() => {
    if (!open) return;
    try {
      const raw = sessionStorage.getItem(REPORT_DRAFT_STORAGE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as { queryText?: string; sql?: string };
      if (typeof d.queryText === "string") setQueryText(d.queryText);
      if (typeof d.sql === "string") setSql(d.sql);
      sessionStorage.removeItem(REPORT_DRAFT_STORAGE_KEY);
    } catch {
      sessionStorage.removeItem(REPORT_DRAFT_STORAGE_KEY);
    }
  }, [open]);

  const previewMutation = useMutation({
    mutationFn: async () => api.reports.preview(accessToken, sql),
    onSuccess: (data) => {
      setPreviewRows(data.rows);
      setPreviewCols(data.columns);
      toast.success("Preview loaded");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveMutation = useMutation({
    mutationFn: async () =>
      api.reports.create(accessToken, {
        name: name.trim(),
        description: description.trim(),
        queryText: queryText.trim(),
        sql: sql.trim(),
        schedule,
      }),
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: ["reports", accessToken] });
      toast.success("Report saved");
      onCreated(r.id);
      onClose();
      setName("");
      setDescription("");
      setQueryText("");
      setSql("");
      setSchedule("manual");
      setPreviewRows(null);
      setPreviewCols([]);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!open) return null;

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-40 bg-black/20 md:bg-black/10"
        aria-label="Close new report panel"
        onClick={onClose}
      />
      <aside
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-border bg-surface-0 shadow-xl",
          className,
        )}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-report-title"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 id="new-report-title" className="text-title text-text-primary">
            New report
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-2 py-1 text-small text-text-secondary hover:bg-surface-1"
          >
            Close
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          <div>
            <label htmlFor="rep-name" className="text-micro font-medium text-text-secondary">
              Name
            </label>
            <input
              id="rep-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-surface-1 px-3 py-2 text-small text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              placeholder="Monthly completions"
            />
          </div>
          <div>
            <label htmlFor="rep-desc" className="text-micro font-medium text-text-secondary">
              Description
            </label>
            <textarea
              id="rep-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="mt-1 w-full rounded-lg border border-border bg-surface-1 px-3 py-2 text-small text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              placeholder="Optional context for your team"
            />
          </div>
          <div>
            <label htmlFor="rep-q" className="text-micro font-medium text-text-secondary">
              Original question (optional)
            </label>
            <textarea
              id="rep-q"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              rows={2}
              className="mt-1 w-full rounded-lg border border-border bg-surface-1 px-3 py-2 text-small text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              placeholder="Natural language question this SQL answers"
            />
          </div>
          <div>
            <label htmlFor="rep-sql" className="text-micro font-medium text-text-secondary">
              SQL (read-only SELECT)
            </label>
            <textarea
              id="rep-sql"
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              rows={8}
              className="mt-1 w-full rounded-lg border border-border bg-surface-1 px-3 py-2 font-mono text-micro text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              spellCheck={false}
            />
          </div>
          <div>
            <span className="text-micro font-medium text-text-secondary">Schedule</span>
            <select
              value={schedule}
              onChange={(e) => setSchedule(e.target.value as Report["schedule"])}
              className="mt-1 w-full rounded-lg border border-border bg-surface-1 px-3 py-2 text-small text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <option value="manual">Manual only</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
            <p className="text-micro text-muted mt-1">Automated runs are stored for a future scheduler.</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => previewMutation.mutate()}
              disabled={previewMutation.isPending || !sql.trim()}
              className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-small font-medium text-text-secondary hover:bg-surface-2 disabled:opacity-50"
            >
              {previewMutation.isPending ? "Previewing…" : "Preview"}
            </button>
            <button
              type="button"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending || !name.trim() || !sql.trim()}
              className="rounded-lg bg-brand-600 px-3 py-2 text-small font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saveMutation.isPending ? "Saving…" : "Save report"}
            </button>
          </div>

          {previewRows !== null ? (
            <div>
              <h3 className="text-small font-semibold text-text-primary">Preview</h3>
              {previewCols.length > 0 ? (
                <ResultTable rows={previewRows} columns={previewCols} className="mt-2" />
              ) : (
                <p className="text-micro text-muted mt-2">No rows returned.</p>
              )}
            </div>
          ) : null}
        </div>
      </aside>
    </>
  );
}
