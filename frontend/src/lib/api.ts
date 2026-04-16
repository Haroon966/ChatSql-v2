import type {
  AgentStep,
  QueryHistoryEntry,
  QueryResult,
  Report,
  ReportDetail,
  ReportListItem,
  ReportPreviewResponse,
  ReportResult,
  SchemaData,
  TableSampleResponse,
  TrainingCandidatesResponse,
} from "@/lib/types";
import { getApiBaseUrl } from "@/lib/constants";

function requestSentBearer(init?: RequestInit): boolean {
  const h = init?.headers;
  if (!h) return false;
  if (typeof Headers !== "undefined" && h instanceof Headers) {
    return h.has("Authorization");
  }
  const o = h as Record<string, string | undefined>;
  return Boolean(o.Authorization ?? o.authorization);
}

/** Invalid/expired JWT: clear NextAuth session so the user can sign in again (fixes 401 loops). */
async function signOutIfStaleSession(status: number, init?: RequestInit): Promise<void> {
  if (status !== 401 || typeof window === "undefined" || !requestSentBearer(init)) return;
  try {
    const { signOut } = await import("next-auth/react");
    await signOut({ callbackUrl: "/" });
  } catch {
    /* ignore */
  }
}

async function notifyNetworkFailure() {
  if (typeof window === "undefined") return;
  try {
    const { toast } = await import("sonner");
    toast.error("Network error — check your connection and try again.", {
      duration: 12000,
      action: {
        label: "Reload",
        onClick: () => window.location.reload(),
      },
    });
  } catch {
    /* ignore */
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
      credentials: "include",
    });
  } catch {
    await notifyNetworkFailure();
    throw new Error("Network request failed");
  }

  if (!res.ok) {
    await signOutIfStaleSession(res.status, init);
    const error = await res.json().catch(() => ({ error: "Unknown error", code: "UNKNOWN" }));
    const message = typeof error?.error === "string" ? error.error : `HTTP ${res.status}`;
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

async function apiFetchEmpty(path: string, init?: RequestInit): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
      credentials: "include",
    });
  } catch {
    await notifyNetworkFailure();
    throw new Error("Network request failed");
  }

  if (!res.ok) {
    await signOutIfStaleSession(res.status, init);
    const body = (await res.json().catch(() => ({}))) as {
      detail?: { error?: string };
      error?: string;
    };
    const fromDetail =
      typeof body.detail === "object" && body.detail && typeof body.detail.error === "string"
        ? body.detail.error
        : undefined;
    const message = fromDetail ?? (typeof body.error === "string" ? body.error : `HTTP ${res.status}`);
    throw new Error(message);
  }
}

export const api = {
  query: {
    history: (accessToken: string) =>
      apiFetch<QueryHistoryEntry[]>("/query/history", {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    feedback: (accessToken: string, historyId: string, value: 1 | -1) =>
      apiFetch<{ ok: boolean }>(`/query/history/${historyId}/feedback`, {
        method: "PATCH",
        body: JSON.stringify({ value }),
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    trainingCandidates: (
      accessToken: string,
      params?: {
        feedback?: 1 | -1;
        unpromotedOnly?: boolean;
        limit?: number;
        offset?: number;
      },
    ) => {
      const sp = new URLSearchParams();
      if (params?.feedback !== undefined) sp.set("feedback", String(params.feedback));
      if (params?.unpromotedOnly === false) sp.set("unpromoted_only", "false");
      if (params?.limit !== undefined) sp.set("limit", String(params.limit));
      if (params?.offset !== undefined) sp.set("offset", String(params.offset));
      const q = sp.toString();
      return apiFetch<TrainingCandidatesResponse>(`/query/training/candidates${q ? `?${q}` : ""}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    },
    trainingPromote: (
      accessToken: string,
      body: { historyId: string; sql: string; question?: string },
    ) =>
      apiFetch<{ ok: boolean; promotedAt: string | null }>("/query/training/promote", {
        method: "POST",
        body: JSON.stringify({
          historyId: body.historyId,
          sql: body.sql,
          ...(body.question !== undefined && body.question !== "" ? { question: body.question } : {}),
        }),
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
  },
  schema: {
    get: (accessToken: string) =>
      apiFetch<SchemaData>("/schema/", {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    sample: (accessToken: string, tableName: string) =>
      apiFetch<TableSampleResponse>(`/schema/tables/${encodeURIComponent(tableName)}/sample`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
  },
  reports: {
    list: (accessToken: string) =>
      apiFetch<ReportListItem[]>("/reports/", {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    get: (accessToken: string, id: string) =>
      apiFetch<ReportDetail>(`/reports/${id}`, { headers: { Authorization: `Bearer ${accessToken}` } }),
    preview: (accessToken: string, sql: string) =>
      apiFetch<ReportPreviewResponse>("/reports/preview", {
        method: "POST",
        body: JSON.stringify({ sql }),
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    create: (
      accessToken: string,
      data: Omit<Report, "id" | "createdAt" | "userId" | "lastRunAt">,
    ) =>
      apiFetch<Report>("/reports/", {
        method: "POST",
        body: JSON.stringify({
          name: data.name,
          description: data.description,
          queryText: data.queryText,
          sql: data.sql,
          schedule: data.schedule,
        }),
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    run: (accessToken: string, id: string) =>
      apiFetch<ReportResult>(`/reports/${id}/run`, {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    delete: (accessToken: string, id: string) =>
      apiFetchEmpty(`/reports/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
  },
};

/** Admin: download `GET /query/training/export` as a file (not JSON-parsed). */
export async function downloadTrainingExport(
  accessToken: string,
  params?: { feedback?: 1 | -1; unpromotedOnly?: boolean },
): Promise<void> {
  const sp = new URLSearchParams();
  if (params?.feedback !== undefined) sp.set("feedback", String(params.feedback));
  if (params?.unpromotedOnly === false) sp.set("unpromoted_only", "false");
  const q = sp.toString();
  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}/query/training/export${q ? `?${q}` : ""}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      credentials: "include",
    });
  } catch {
    await notifyNetworkFailure();
    throw new Error("Network request failed");
  }
  if (!res.ok) {
    await signOutIfStaleSession(res.status, { headers: { Authorization: `Bearer ${accessToken}` } });
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    const message = typeof err?.error === "string" ? err.error : `HTTP ${res.status}`;
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "training-export.json";
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface StreamQueryResult {
  result: QueryResult;
  /** Authoritative steps from the final SSE event (full pipeline). */
  steps: AgentStep[];
}

export interface StreamQueryOptions {
  /** Prior transcript for multi-turn follow-ups (sent only on POST streaming path). */
  conversationContext?: string;
}

function streamQueryGet(
  question: string,
  onStep: (step: AgentStep) => void,
): Promise<StreamQueryResult> {
  return new Promise((resolve, reject) => {
    const url = `/api/query/stream?q=${encodeURIComponent(question)}`;
    const es = new EventSource(url, { withCredentials: true });

    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as
          | AgentStep
          | { done: true; result: QueryResult; steps?: AgentStep[] };
        if ("done" in data && data.done) {
          es.close();
          const steps = Array.isArray(data.steps) ? data.steps : [];
          resolve({ result: data.result, steps });
          return;
        }
        if (typeof data === "object" && data && "step" in data) {
          onStep(data as AgentStep);
        }
      } catch {
        es.close();
        reject(new Error("Stream parse failed"));
      }
    };

    es.onerror = () => {
      es.close();
      reject(new Error("Stream connection failed"));
    };
  });
}

async function streamQueryPost(
  question: string,
  conversationContext: string,
  onStep: (step: AgentStep) => void,
): Promise<StreamQueryResult> {
  let res: Response;
  try {
    res = await fetch("/api/query/stream", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, conversationContext }),
      cache: "no-store",
    });
  } catch {
    await notifyNetworkFailure();
    throw new Error("Network request failed");
  }

  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined") {
      try {
        const { signOut } = await import("next-auth/react");
        await signOut({ callbackUrl: "/" });
      } catch {
        /* ignore */
      }
    }
    throw new Error(res.status === 401 ? "Unauthorized" : `HTTP ${res.status}`);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error("Stream connection failed");
  }

  const decoder = new TextDecoder();
  let buffer = "";

  const handlePayload = (raw: string): StreamQueryResult | null => {
    const data = JSON.parse(raw) as
      | AgentStep
      | { done: true; result: QueryResult; steps?: AgentStep[] };
    if ("done" in data && data.done) {
      const steps = Array.isArray(data.steps) ? data.steps : [];
      return { result: data.result, steps };
    }
    if (typeof data === "object" && data && "step" in data) {
      onStep(data as AgentStep);
    }
    return null;
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";
    for (const block of chunks) {
      for (const line of block.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const payload = line.startsWith("data: ") ? line.slice(6) : line.slice(5).trimStart();
        if (!payload.trim()) continue;
        try {
          const out = handlePayload(payload);
          if (out) return out;
        } catch {
          throw new Error("Stream parse failed");
        }
      }
    }
  }

  if (buffer.trim()) {
    for (const line of buffer.split("\n")) {
      if (!line.startsWith("data:")) continue;
      const payload = line.startsWith("data: ") ? line.slice(6) : line.slice(5).trimStart();
      if (!payload.trim()) continue;
      try {
        const out = handlePayload(payload);
        if (out) return out;
      } catch {
        throw new Error("Stream parse failed");
      }
    }
  }

  throw new Error("Stream ended without result");
}

export function streamQuery(
  question: string,
  onStep: (step: AgentStep) => void,
  options?: StreamQueryOptions,
): Promise<StreamQueryResult> {
  const ctx = options?.conversationContext?.trim() ?? "";
  if (ctx.length > 0) {
    return streamQueryPost(question, ctx, onStep);
  }
  return streamQueryGet(question, onStep);
}
