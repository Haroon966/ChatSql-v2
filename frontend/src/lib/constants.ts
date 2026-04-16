/** Product name shown across the web UI (nav, login, exports, errors). */
export const APP_NAME = "ChatSQL";

const DEFAULT_API = "http://localhost:8000";

/**
 * Base URL for FastAPI calls.
 * - In the browser: always `NEXT_PUBLIC_API_URL` (e.g. http://localhost:8000).
 * - On the server (Docker): set `INTERNAL_API_URL` (e.g. http://backend:8000) so
 *   Route Handlers and NextAuth are not calling localhost inside the container.
 *
 * Use bracket access for `INTERNAL_API_URL` so Next.js does not inline it as
 * `undefined` at build time (when it is unset during `next build`).
 */
export function getApiBaseUrl(): string {
  if (typeof window === "undefined") {
    const internal = process.env["INTERNAL_API_URL"]?.trim();
    if (internal) return internal;
  }
  const pub = process.env["NEXT_PUBLIC_API_URL"]?.trim();
  if (pub) return pub;
  return DEFAULT_API;
}

export const ROUTES = {
  login: "/",
  chat: "/chat",
  schema: "/schema",
  reports: "/reports",
  training: "/training",
} as const;

/** SessionStorage key for "Save as report" prefill from chat. */
export const REPORT_DRAFT_STORAGE_KEY = "chatsql-report-draft-v1";

/** Teacher-training domain — NL query examples (Phase 3 empty state). */
export const EXAMPLE_CHAT_QUESTIONS = [
  "How many teachers completed Level 0 training?",
  "List teachers who have not completed Level 2 training this year.",
  "How many training sessions were completed last month?",
  "Which training level has the highest completion rate?",
  "Show a count of teachers by department.",
  "Draw a simple diagram of training levels and how they relate to sessions.",
] as const;
