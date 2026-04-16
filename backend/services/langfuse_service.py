"""Optional Langfuse: one trace per query with step metadata (no-op when keys unset)."""

from __future__ import annotations

import logging
from typing import Any

from config import get_settings

logger = logging.getLogger(__name__)


def flush_query_trace(
    *,
    trace_id: str,
    user_id: str,
    question: str,
    steps: list[dict[str, Any]],
    output: dict[str, Any] | None,
) -> None:
    settings = get_settings()
    if not settings.langfuse_public_key or not settings.langfuse_secret_key:
        return
    try:
        from langfuse import Langfuse

        lf = Langfuse(
            public_key=settings.langfuse_public_key,
            secret_key=settings.langfuse_secret_key,
            host=settings.langfuse_host,
        )
        meta_steps = [{"step": s.get("step"), "status": s.get("status"), "detail": (s.get("detail") or "")[:500]} for s in steps[:40]]
        summary = {}
        if output:
            summary = {
                "questionId": output.get("questionId"),
                "answer": (output.get("answer") or "")[:2000],
                "sql": (output.get("sql") or "")[:4000],
                "chartType": output.get("chartType"),
            }
        # High-level client API varies by minor version; keep kwargs minimal.
        lf.trace(
            name="nl-query",
            user_id=user_id,
            metadata={
                "trace_id": trace_id,
                "question": question,
                "agent_steps": meta_steps,
                "step_count": len(steps),
                "result": summary,
            },
        )
        lf.flush()
    except Exception as exc:  # noqa: BLE001
        logger.debug("langfuse flush_query_trace skipped: %s", exc)
