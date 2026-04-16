"use client";

import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";

import { api } from "@/lib/api";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";

import { SchemaMapExperience } from "./SchemaMapExperience";

export function SchemaPageClient() {
  const { data: session, status } = useSession();
  const accessToken = session?.accessToken;

  const query = useQuery({
    queryKey: ["schema", accessToken],
    queryFn: () => api.schema.get(accessToken!),
    enabled: status === "authenticated" && Boolean(accessToken),
  });

  if (status === "loading") {
    return <p className="text-small text-muted">Loading session…</p>;
  }

  if (query.isError) {
    return (
      <div className="rounded-xl border border-border bg-surface-1 p-4">
        <p className="text-small text-error">{query.error?.message ?? "Could not load schema."}</p>
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="mt-3 rounded-lg border border-border bg-surface-0 px-3 py-2 text-small font-medium text-text-secondary hover:bg-surface-2 focus-visible:outline focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          Retry
        </button>
      </div>
    );
  }

  if (query.isLoading || !query.data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-live="polite">
        <LoadingSkeleton className="h-10 w-full max-w-lg" />
        <LoadingSkeleton className="h-[min(60vh,36rem)] w-full min-h-[16rem]" />
      </div>
    );
  }

  return <SchemaMapExperience schema={query.data} accessToken={accessToken} />;
}
