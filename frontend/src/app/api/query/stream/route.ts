import { auth } from "@/auth";
import { getApiBaseUrl } from "@/lib/constants";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.accessToken) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
  }

  const q = req.nextUrl.searchParams.get("q");
  if (!q) {
    return NextResponse.json({ error: "Missing q", code: "INVALID_INPUT" }, { status: 400 });
  }

  const upstream = await fetch(
    `${getApiBaseUrl()}/query/stream?q=${encodeURIComponent(q)}`,
    {
      headers: { Authorization: `Bearer ${session.accessToken}` },
      cache: "no-store",
    },
  );

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.accessToken) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
  }

  let body: { question?: string; conversationContext?: string };
  try {
    body = (await req.json()) as { question?: string; conversationContext?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON", code: "INVALID_INPUT" }, { status: 400 });
  }

  const question = typeof body.question === "string" ? body.question : "";
  if (question.trim().length < 3) {
    return NextResponse.json({ error: "Question too short", code: "INVALID_INPUT" }, { status: 400 });
  }

  const conversationContext =
    typeof body.conversationContext === "string" ? body.conversationContext.slice(0, 4000) : "";

  const upstream = await fetch(`${getApiBaseUrl()}/query/stream`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ question: question.trim(), conversationContext }),
    cache: "no-store",
  });

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
