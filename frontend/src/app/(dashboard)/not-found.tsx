import Link from "next/link";

import { APP_NAME, ROUTES } from "@/lib/constants";

export default function DashboardNotFound() {
  return (
    <div className="mx-auto max-w-lg py-12 text-center">
      <p className="text-small font-semibold text-text-primary">{APP_NAME}</p>
      <p className="text-micro font-semibold uppercase tracking-wide text-text-muted mt-2">404</p>
      <h1 className="text-heading text-text-primary mt-1">Page not found</h1>
      <p className="text-body text-text-secondary mt-2">
        This URL is not part of {APP_NAME}. Use the sidebar or go back to Chat.
      </p>
      <Link
        href={ROUTES.chat}
        className="mt-6 inline-flex rounded-lg bg-brand-600 px-4 py-2 text-small font-semibold text-white hover:bg-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        Back to Chat
      </Link>
    </div>
  );
}
