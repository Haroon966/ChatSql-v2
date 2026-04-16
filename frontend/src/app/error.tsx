"use client";

import Link from "next/link";

import { APP_NAME, ROUTES } from "@/lib/constants";

export default function AppError({
  error: _error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  void _error;
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-6 px-6 py-12 text-center">
      <div>
        <p className="text-small font-semibold text-text-primary">{APP_NAME}</p>
        <p className="text-micro font-semibold uppercase tracking-wide text-text-muted mt-2">Something went wrong</p>
        <h1 className="text-heading text-text-primary mt-2">We could not load this page</h1>
        <p className="text-body text-text-secondary mt-2 max-w-md">
          Try again, or return to Chat. If the problem continues, contact an administrator.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-lg bg-brand-600 px-4 py-2 text-small font-semibold text-white hover:bg-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Try again
        </button>
        <Link
          href={ROUTES.chat}
          className="rounded-lg border border-border bg-surface-0 px-4 py-2 text-small font-medium text-text-secondary hover:bg-surface-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Go to Chat
        </Link>
      </div>
    </div>
  );
}
