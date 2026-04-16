"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, X } from "lucide-react";

import { fetchHealthStatus } from "@/lib/health";
import { cn } from "@/lib/utils";

const DISMISS_KEY = "chatsql_health_banner_dismissed";

export function SystemHealthBanner() {
  const [dismissed, setDismissed] = useState(false);

  const { data: health } = useQuery({
    queryKey: ["systemHealth"],
    queryFn: fetchHealthStatus,
    refetchInterval: 30_000,
    staleTime: 10_000,
    retry: 1,
  });

  useEffect(() => {
    if (typeof window === "undefined" || health === undefined) return;
    if (health.kind === "ok") {
      sessionStorage.removeItem(DISMISS_KEY);
      setDismissed(false);
      return;
    }
    setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
  }, [health]);

  if (!health || health.kind === "ok") return null;
  if (dismissed) return null;

  const isCritical = health.kind === "app_db_down" || health.kind === "api_unreachable";

  return (
    <div
      role="alert"
      className={cn(
        "flex shrink-0 items-start gap-3 border-b px-4 py-3 md:px-8",
        isCritical
          ? "border-red-500/40 bg-red-950/35 text-red-100"
          : "border-[color:var(--golden)]/35 bg-[color:var(--golden-dim)] text-[var(--text-primary)]",
      )}
    >
      <AlertTriangle
        className={cn("mt-0.5 size-5 shrink-0", isCritical ? "text-red-400" : "text-[var(--warning)]")}
        aria-hidden
      />
      <div className="min-w-0 flex-1 text-sm leading-snug">
        <p className="font-semibold">{isCritical ? "Service unavailable" : "Degraded data connection"}</p>
        <p className={cn("mt-1", isCritical ? "text-red-100/90" : "text-[var(--text-secondary)]")}>
          {health.message}
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          if (typeof window !== "undefined") sessionStorage.setItem(DISMISS_KEY, "1");
          setDismissed(true);
        }}
        className={cn(
          "inline-flex shrink-0 rounded-md p-1.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2",
          isCritical
            ? "text-red-200 hover:bg-red-500/20 focus-visible:outline-red-300"
            : "text-[var(--text-secondary)] hover:bg-black/10 focus-visible:outline-[var(--golden)] dark:hover:bg-white/10",
        )}
        aria-label="Dismiss alert until service is healthy again"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
