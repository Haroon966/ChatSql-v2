"use client";

import { APP_NAME } from "@/lib/constants";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, padding: "2rem", background: "#f8f9fb" }}>
        <p style={{ fontSize: "0.875rem", fontWeight: 600, color: "#0d1117", margin: 0 }}>{APP_NAME}</p>
        <h1 style={{ fontSize: "1.5rem", color: "#0d1117", marginTop: "0.5rem" }}>Application error</h1>
        <p style={{ color: "#4b5563", maxWidth: "28rem" }}>
          A critical error occurred in {APP_NAME}. Please reload the page. If the problem continues, contact support.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          style={{
            marginTop: "1rem",
            padding: "0.5rem 1rem",
            borderRadius: "0.5rem",
            border: "1px solid #e4e7ec",
            background: "#fff",
            cursor: "pointer",
          }}
        >
          Try again
        </button>
        {process.env.NODE_ENV === "development" ? (
          <pre style={{ marginTop: "1rem", fontSize: "0.75rem", overflow: "auto" }}>{error.message}</pre>
        ) : null}
      </body>
    </html>
  );
}
