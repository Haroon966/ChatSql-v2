import type { NextRequest } from "next/server";

import { ensureCopilotEnvLoaded } from "@/lib/ensure-copilot-env";

export const dynamic = "force-dynamic";

function disabledResponse() {
  return Response.json(
    {
      ok: false,
      error:
        "GROQ_API_KEY is missing for the Next.js server. Add it to frontend/.env.local and restart `npm run dev`, or set GROQ_API_KEY in the environment when using Docker (e.g. root .env loaded by docker compose).",
      code: "COPILOT_RUNTIME_DISABLED",
    },
    { status: 503 },
  );
}

type FetchHandler = (request: Request) => Promise<Response>;

/** Recreate if the key changes (e.g. dev env reload). */
let handlerCache: { apiKey: string; handler: FetchHandler } | null = null;

async function getCopilotHandler(apiKey: string): Promise<FetchHandler> {
  if (handlerCache?.apiKey === apiKey) {
    return handlerCache.handler;
  }

  const { CopilotRuntime, GroqAdapter } = await import("@copilotkit/runtime");
  const { createCopilotRuntimeHandler } = await import("@copilotkit/runtime/v2");
  const { Groq } = await import("groq-sdk");

  const model =
    process.env.GROQ_COPILOT_MODEL?.trim() || "llama-3.3-70b-versatile";
  const serviceAdapter = new GroqAdapter({
    groq: new Groq({ apiKey }),
    model,
  });

  const runtime = new CopilotRuntime();
  runtime.handleServiceAdapter(serviceAdapter);

  const handler = createCopilotRuntimeHandler({
    runtime: runtime.instance,
    basePath: "/api/copilotkit",
    mode: "multi-route",
    cors: true,
  });

  handlerCache = { apiKey, handler };
  return handler;
}

async function copilotHandler(req: NextRequest) {
  ensureCopilotEnvLoaded();
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    return disabledResponse();
  }

  const handler = await getCopilotHandler(apiKey);
  return handler(req);
}

export const GET = copilotHandler;
export const POST = copilotHandler;
export const PUT = copilotHandler;
export const PATCH = copilotHandler;
export const DELETE = copilotHandler;
export const OPTIONS = copilotHandler;
