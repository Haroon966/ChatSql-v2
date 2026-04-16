"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { ChevronDown, Download, LogOut, Search } from "lucide-react";
import { toast } from "sonner";

import { AppLogo } from "@/components/AppLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { APP_NAME, ROUTES } from "@/lib/constants";
import { cn, initialsFromName } from "@/lib/utils";

const PAGE_TITLES: { prefix: string; title: string }[] = [
  { prefix: "/chat", title: "Chat" },
  { prefix: "/schema", title: "Schema Map" },
  { prefix: "/reports", title: "Reports" },
  { prefix: "/training", title: "SQL training" },
];

function titleForPath(pathname: string | null) {
  if (!pathname) return APP_NAME;
  const hit = PAGE_TITLES.find((p) => pathname === p.prefix || pathname.startsWith(`${p.prefix}/`));
  return hit?.title ?? APP_NAME;
}

export function TopNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const { data } = useSession();
  const title = titleForPath(pathname);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(e: PointerEvent) {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || buttonRef.current?.contains(t)) return;
      setMenuOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const user = data?.user;
  const initials = initialsFromName(user?.name, user?.email);
  const role = user?.role ?? "viewer";

  return (
    <header
      className={cn(
        "relative z-10 flex h-[54px] shrink-0 items-center justify-between border-b border-border px-5 backdrop-blur-md",
        "bg-[var(--topbar-bg)] supports-[backdrop-filter]:bg-[var(--topbar-bg)]",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <AppLogo variant="header" className="opacity-95" />
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3ecb7a] shadow-[0_0_8px_rgba(62,203,122,0.6)] motion-safe:animate-chatsql-blink"
          aria-hidden
        />
        <p className="truncate text-base font-bold tracking-tight text-text-primary">{title}</p>
        <span className="hidden shrink-0 rounded-full border border-[rgba(240,78,35,0.3)] bg-[var(--ember-dim)] px-2.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[1.5px] text-brand-500 sm:inline">
          ChatSQL v2
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 pl-2">
        <ThemeToggle />
        <button
          type="button"
          title="Export"
          aria-label="Export (coming soon)"
          onClick={() => toast.message("Export", { description: "Connect this to your export flow when ready." })}
          className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-transparent text-text-secondary transition-colors hover:border-border hover:bg-surface-2 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--topbar-bg)]"
        >
          <Download className="h-[15px] w-[15px]" strokeWidth={2} aria-hidden />
        </button>
        <button
          type="button"
          title="Search"
          aria-label="Search (coming soon)"
          onClick={() => toast.message("Search", { description: "Global search can plug in here." })}
          className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-transparent text-text-secondary transition-colors hover:border-border hover:bg-surface-2 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--topbar-bg)]"
        >
          <Search className="h-[15px] w-[15px]" strokeWidth={2} aria-hidden />
        </button>

        <div className="relative ml-1 flex shrink-0 items-center">
          <button
            ref={buttonRef}
            type="button"
            className="flex items-center gap-2 rounded-lg border border-border bg-surface-1 px-2 py-1.5 text-left transition-colors hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-controls={listId}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-[var(--golden)] text-micro font-bold text-white"
              aria-hidden
            >
              {initials}
            </span>
            <span className="hidden max-w-[10rem] flex-col sm:flex">
              <span className="text-small font-medium text-text-primary truncate">{user?.name ?? "Account"}</span>
              <span className="font-mono text-micro text-text-muted truncate">{user?.email}</span>
            </span>
            <ChevronDown className={cn("hidden h-4 w-4 shrink-0 text-text-muted sm:block", menuOpen && "rotate-180")} aria-hidden />
          </button>

          {menuOpen ? (
            <div
              ref={menuRef}
              id={listId}
              role="menu"
              aria-label="Account menu"
              className="absolute right-0 top-full z-50 mt-1 w-56 rounded-xl border border-border bg-surface-1 py-1 shadow-[var(--shadow)]"
            >
              <div className="border-b border-border px-3 py-2 sm:hidden">
                <div className="text-small font-medium text-text-primary truncate">{user?.name}</div>
                <div className="font-mono text-micro text-text-muted truncate">{user?.email}</div>
                <div className="mt-1">
                  <span className="inline-flex rounded-full bg-surface-2 px-2 py-0.5 font-mono text-micro font-medium capitalize text-text-secondary ring-1 ring-border">
                    {role}
                  </span>
                </div>
              </div>
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-small text-text-secondary hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none"
                onClick={() => {
                  setMenuOpen(false);
                  void signOut({ callbackUrl: ROUTES.login });
                }}
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden />
                Log out
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
