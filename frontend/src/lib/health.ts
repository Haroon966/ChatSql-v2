import { getApiBaseUrl } from "@/lib/constants";

export type HealthStatus =
  | { kind: "ok" }
  | { kind: "app_db_down"; message: string }
  | { kind: "data_db_down"; message: string }
  | { kind: "api_unreachable"; message: string };

type HealthJson = {
  status?: string;
  database?: boolean;
  data_database?: boolean;
  error?: string;
};

/**
 * Public GET /health (no auth). Used for global degraded-state banner.
 */
export async function fetchHealthStatus(): Promise<HealthStatus> {
  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}/health`, {
      method: "GET",
      credentials: "omit",
      cache: "no-store",
    });
  } catch {
    return { kind: "api_unreachable", message: "Cannot reach the ChatSQL API." };
  }

  if (res.status === 503) {
    const body = (await res.json().catch(() => ({}))) as HealthJson;
    const msg = typeof body.error === "string" ? body.error : "Database unavailable";
    return { kind: "app_db_down", message: msg };
  }

  if (!res.ok) {
    return { kind: "api_unreachable", message: `The API returned HTTP ${res.status}.` };
  }

  const body = (await res.json().catch(() => ({}))) as HealthJson;
  if (body.status !== "ok" || body.database === false) {
    return { kind: "app_db_down", message: "Database unavailable" };
  }

  if (body.data_database === false) {
    return {
      kind: "data_db_down",
      message:
        "The analytics database is unreachable. Natural language queries and the schema map may fail until it is available again.",
    };
  }

  return { kind: "ok" };
}
