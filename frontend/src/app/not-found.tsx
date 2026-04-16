import Link from "next/link";

import { APP_NAME, ROUTES } from "@/lib/constants";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-surface-1 px-6 py-12 text-center">
      <div>
        <p className="text-small font-semibold text-text-primary">{APP_NAME}</p>
        <p className="text-micro font-semibold uppercase tracking-wide text-text-muted mt-2">Error 404</p>
        <h1 className="text-display text-text-primary mt-1">Page not found</h1>
        <p className="text-body text-text-secondary mt-3 max-w-md">
          The address may be mistyped, or the page may have been moved.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href={ROUTES.chat}
          className="rounded-lg bg-brand-600 px-4 py-2 text-small font-semibold text-white hover:bg-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Go to Chat
        </Link>
        <Link
          href={ROUTES.login}
          className="rounded-lg border border-border bg-surface-0 px-4 py-2 text-small font-medium text-text-secondary hover:bg-surface-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}
