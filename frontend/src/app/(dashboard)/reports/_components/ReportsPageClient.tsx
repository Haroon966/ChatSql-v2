"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/lib/api";
import { useReports } from "@/hooks/useReports";
import { EmptyState } from "@/components/EmptyState";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import type { ReportListItem } from "@/lib/types";

import { DeleteReportConfirmDialog } from "./DeleteReportConfirmDialog";
import { ReportCard } from "./ReportCard";
import { ReportNewPanel } from "./ReportNewPanel";

export function ReportsPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const { data: session, status } = useSession();
  const accessToken = session?.accessToken;
  const role = session?.user?.role;
  const isAdmin = role === "admin";

  const { data: reports, isLoading, isError, error, refetch } = useReports(accessToken);
  const [newOpen, setNewOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  const dismissDeleteDialog = useCallback(() => {
    setDeleteTarget(null);
  }, []);

  useEffect(() => {
    if (searchParams.get("new") === "1" && isAdmin) {
      setNewOpen(true);
      router.replace("/reports", { scroll: false });
    }
  }, [searchParams, isAdmin, router]);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.reports.delete(accessToken!, id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["reports", accessToken] });
      toast.success("Report deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const confirmDelete = useCallback(() => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    deleteMutation.mutate(id);
  }, [deleteTarget, deleteMutation]);

  const openDeleteDialog = useCallback((report: ReportListItem) => {
    setDeleteTarget({ id: report.id, name: report.name });
  }, []);

  if (status === "loading") {
    return <p className="text-small text-muted">Loading session…</p>;
  }

  if (!accessToken) {
    return <p className="text-small text-muted">Sign in to view reports.</p>;
  }

  if (isError) {
    return (
      <div className="rounded-xl border border-border bg-surface-1 p-4">
        <p className="text-small text-error">{error?.message ?? "Could not load reports."}</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mt-3 rounded-lg border border-border bg-surface-0 px-3 py-2 text-small font-medium text-text-secondary hover:bg-surface-2"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-headline text-text-primary">Reports</h1>
          <p className="text-small text-text-secondary mt-1">
            Saved queries everyone can run. Only admins can create or delete reports.
          </p>
        </div>
        {isAdmin ? (
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-small font-medium text-white hover:bg-brand-700 focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <Plus className="h-4 w-4" aria-hidden />
            New report
          </button>
        ) : null}
      </div>

      {isLoading ? (
        <div className="space-y-4" aria-busy="true" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <LoadingSkeleton className="h-10 w-48 max-w-full" />
            {isAdmin ? <LoadingSkeleton className="h-11 w-36" /> : null}
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <li>
              <LoadingSkeleton className="h-44 w-full" />
            </li>
            <li>
              <LoadingSkeleton className="h-44 w-full" />
            </li>
            <li className="sm:max-xl:hidden xl:block">
              <LoadingSkeleton className="h-44 w-full" />
            </li>
          </ul>
        </div>
      ) : !reports?.length ? (
        <EmptyState
          title="No reports yet"
          description={
            isAdmin
              ? "Create a saved report so your team can run the same query anytime."
              : "An admin can create reports that appear here for everyone."
          }
          action={
            isAdmin ? (
              <button
                type="button"
                onClick={() => setNewOpen(true)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-small font-medium text-white hover:bg-brand-700 focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden />
                New report
              </button>
            ) : undefined
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {reports.map((r) => (
            <li key={r.id}>
              <ReportCard report={r} isAdmin={isAdmin} onRequestDelete={openDeleteDialog} />
            </li>
          ))}
        </ul>
      )}

      <DeleteReportConfirmDialog
        open={deleteTarget !== null}
        reportName={deleteTarget?.name ?? ""}
        onDismiss={dismissDeleteDialog}
        onConfirm={confirmDelete}
      />

      {isAdmin && accessToken ? (
        <ReportNewPanel
          open={newOpen}
          onClose={() => setNewOpen(false)}
          accessToken={accessToken}
          onCreated={(id) => router.push(`/reports/${id}`)}
        />
      ) : null}
    </div>
  );
}
