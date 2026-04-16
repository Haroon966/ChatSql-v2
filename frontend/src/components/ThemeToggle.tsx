"use client";

import { useAppTheme } from "@/components/ThemeProvider";
import { cn } from "@/lib/utils";

export function ThemeToggle() {
  const { theme, setTheme, mounted } = useAppTheme();

  if (!mounted) {
    return (
      <div
        className="flex h-8 w-[62px] items-center rounded-full border border-border bg-surface-2 px-1"
        aria-hidden
      />
    );
  }

  return (
    <div
      className="flex items-center gap-0.5 rounded-full border border-border bg-surface-2 p-0.5"
      role="group"
      aria-label="Theme"
    >
      <button
        type="button"
        onClick={() => setTheme("dark")}
        className={cn(
          "flex h-[26px] w-7 items-center justify-center rounded-2xl text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-2",
          theme === "dark"
            ? "bg-brand-500 text-white shadow-[0_0_10px_rgba(240,78,35,0.25)]"
            : "text-text-muted hover:text-text-primary",
        )}
        aria-pressed={theme === "dark"}
        title="Dark theme"
      >
        <span aria-hidden>🌙</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme("light")}
        className={cn(
          "flex h-[26px] w-7 items-center justify-center rounded-2xl text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-2",
          theme === "light"
            ? "bg-brand-500 text-white shadow-[0_0_10px_rgba(240,78,35,0.25)]"
            : "text-text-muted hover:text-text-primary",
        )}
        aria-pressed={theme === "light"}
        title="Light theme"
      >
        <span aria-hidden>☀️</span>
      </button>
    </div>
  );
}
