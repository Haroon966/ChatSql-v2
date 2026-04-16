"use client";

import type { ComponentType } from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { Map, MessageSquare, Plus, ScrollText, Settings, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { AppLogo } from "@/components/AppLogo";
import { api } from "@/lib/api";
import { ROUTES } from "@/lib/constants";
import { cn, initialsFromName } from "@/lib/utils";
import { useChatStore } from "@/store/chatStore";

const COLLAPSE_KEY = "chatsql-sidebar-collapsed";

interface NavItem {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  tip: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: ROUTES.chat, label: "Chat", icon: MessageSquare, tip: "Chat" },
  { href: ROUTES.schema, label: "Schema Map", icon: Map, tip: "Schema" },
  { href: ROUTES.reports, label: "Reports", icon: ScrollText, tip: "Reports" },
];

const ADMIN_NAV_ITEMS: NavItem[] = [
  { href: ROUTES.training, label: "SQL training", icon: Sparkles, tip: "Training" },
];

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { data } = useSession();
  const accessToken = data?.accessToken;
  const role = data?.user?.role ?? "viewer";
  const initials = initialsFromName(data?.user?.name, data?.user?.email);

  const clearChat = useChatStore((s) => s.clearChat);
  const requestRunQuery = useChatStore((s) => s.requestRunQuery);

  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      const v = localStorage.getItem(COLLAPSE_KEY);
      if (v === "1") setCollapsed(true);
    } catch {
      /* ignore */
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      const next = !c;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const historyQuery = useQuery({
    queryKey: ["queryHistory", accessToken],
    queryFn: () => api.query.history(accessToken!),
    enabled: !!accessToken,
  });

  return (
    <aside
      className={cn(
        "relative z-20 flex h-full shrink-0 flex-col border-r border-border bg-surface-1 transition-[width,min-width] duration-[280ms] ease-[cubic-bezier(0.4,0,0.2,1)]",
        collapsed ? "w-[60px] min-w-[60px]" : "w-[240px] min-w-[240px]",
      )}
      aria-label="Main navigation"
    >
      <button
        type="button"
        onClick={toggleCollapsed}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className={cn(
          "absolute -right-[13px] top-5 z-30 flex h-[26px] w-[26px] items-center justify-center rounded-full border border-border bg-surface-1 text-text-muted shadow-sm transition-transform duration-300 hover:bg-surface-3 hover:text-text-primary",
          collapsed && "rotate-180",
        )}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          <polyline points="15,18 9,12 15,6" />
        </svg>
      </button>

      <div className="shrink-0 border-b border-border px-3.5 pb-3.5 pt-[18px]">
        <div className={cn("mb-3.5 flex items-center gap-2.5 overflow-hidden", collapsed && "justify-center")}>
          <span className="relative flex shrink-0 overflow-hidden rounded-lg shadow-[0_0_20px_rgba(240,78,35,0.15)] ring-1 ring-border/60">
            <span
              className="absolute -right-0.5 -top-0.5 z-[1] h-2 w-2 animate-pulse rounded-full bg-[var(--golden)]"
              aria-hidden
            />
            <AppLogo variant="sidebar" priority />
          </span>
          <div className={cn("min-w-0 overflow-hidden", collapsed && "hidden")}>
            <div className="truncate text-[17px] font-extrabold leading-none tracking-tight text-text-primary">
              Chat<span className="text-brand-500">SQL</span>
            </div>
            <div className="mt-0.5 font-mono text-[9px] font-medium uppercase tracking-[2px] text-[var(--golden)]">
              NL → SQL Engine
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            clearChat();
            void router.push(ROUTES.chat);
          }}
          className={cn(
            "flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-brand-500 px-3 py-2.5 text-xs font-semibold tracking-wide text-white shadow-[0_2px_12px_rgba(240,78,35,0.25)] transition hover:bg-brand-600 hover:shadow-[0_4px_20px_rgba(240,78,35,0.25)] motion-safe:hover:-translate-y-px",
            collapsed && "px-2.5",
          )}
        >
          <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden />
          <span className={cn("truncate", collapsed && "sr-only")}>New Query</span>
        </button>
      </div>

      <nav className="shrink-0 space-y-0.5 px-2 pb-2 pt-2.5" aria-label="App sections">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              data-tip={item.tip}
              aria-current={active ? "page" : undefined}
              title={collapsed ? item.label : undefined}
              className={cn(
                "relative flex min-h-[40px] items-center gap-2.5 overflow-hidden rounded-[10px] px-2.5 py-2 text-[13px] font-medium transition-colors",
                active
                  ? "bg-[var(--ember-dim)] text-brand-500 before:absolute before:left-0 before:top-[20%] before:bottom-[20%] before:w-[3px] before:rounded-r before:bg-brand-500"
                  : "text-text-secondary hover:bg-surface-2 hover:text-text-primary",
                collapsed && "justify-center px-2.5",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span className={cn("truncate transition-opacity duration-[280ms]", collapsed && "sr-only w-0 opacity-0")}>
                {item.label}
              </span>
            </Link>
          );
        })}
        {role === "admin" &&
          ADMIN_NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                data-tip={item.tip}
                aria-current={active ? "page" : undefined}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "relative flex min-h-[40px] items-center gap-2.5 overflow-hidden rounded-[10px] px-2.5 py-2 text-[13px] font-medium transition-colors",
                  active
                    ? "bg-[var(--ember-dim)] text-brand-500 before:absolute before:left-0 before:top-[20%] before:bottom-[20%] before:w-[3px] before:rounded-r before:bg-brand-500"
                    : "text-text-secondary hover:bg-surface-2 hover:text-text-primary",
                  collapsed && "justify-center px-2.5",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                <span
                  className={cn("truncate transition-opacity duration-[280ms]", collapsed && "sr-only w-0 opacity-0")}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
      </nav>

      <div
        className={cn(
          "px-[18px] pb-1 pt-3.5 font-mono text-[9px] font-semibold uppercase tracking-[2px] text-text-muted transition-opacity duration-[280ms]",
          collapsed && "sr-only opacity-0",
        )}
      >
        Recent Queries
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2.5 [scrollbar-width:thin]">
        {!accessToken ? (
          <p className={cn("px-2.5 py-1 font-mono text-[10px] text-text-muted", collapsed && "sr-only")}>Sign in for history.</p>
        ) : historyQuery.isLoading ? (
          <ul className={cn("space-y-1", collapsed && "hidden")} aria-busy="true">
            {[0, 1, 2].map((i) => (
              <li key={i} className="h-9 animate-pulse rounded-lg bg-surface-2" />
            ))}
          </ul>
        ) : historyQuery.isError ? (
          <p className={cn("px-2.5 text-[11px] text-error", collapsed && "sr-only")}>Could not load.</p>
        ) : !historyQuery.data?.length ? (
          <p className={cn("px-2.5 font-mono text-[10px] text-text-muted", collapsed && "sr-only")}>No queries yet.</p>
        ) : (
          <ul className={cn("space-y-0.5", collapsed && "hidden")}>
            {historyQuery.data.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  onClick={() => {
                    void router.push(ROUTES.chat);
                    requestRunQuery(h.question);
                  }}
                  className="w-full rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1"
                >
                  <div className="truncate text-xs font-normal text-text-secondary">{h.question}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-text-muted">
                    {new Date(h.createdAt).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="shrink-0 space-y-1 border-t border-border p-2">
        <button
          type="button"
          title={collapsed ? "Settings" : undefined}
          onClick={() => toast.message("Settings", { description: "Account preferences will live here." })}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-xs font-medium text-text-secondary transition-colors hover:bg-surface-2",
            collapsed && "justify-center",
          )}
        >
          <Settings className="h-4 w-4 shrink-0 text-text-muted" aria-hidden />
          <span className={cn("truncate", collapsed && "sr-only")}>Settings</span>
        </button>
        <div
          className={cn(
            "flex cursor-default items-center gap-2.5 overflow-hidden rounded-[10px] px-2.5 py-2",
            collapsed && "justify-center",
          )}
        >
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-[var(--golden)] text-[11px] font-bold text-white"
            aria-hidden
          >
            {initials}
          </span>
          <div className={cn("min-w-0", collapsed && "hidden")}>
            <div className="truncate text-xs font-semibold text-text-primary">{data?.user?.name ?? "Signed in"}</div>
            <div className="truncate font-mono text-[10px] text-text-muted">{data?.user?.email ?? ""}</div>
            <span className="mt-0.5 inline-block rounded-full bg-surface-2 px-2 py-0.5 font-mono text-[9px] font-medium capitalize text-text-secondary ring-1 ring-border">
              {role}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
