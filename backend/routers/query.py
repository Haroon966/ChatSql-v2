import asyncio
import json
import logging
import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field

from agent.graph import agent_graph
from agent.state import AgentState
from config import get_settings
from db.models import User
from langgraph.errors import GraphRecursionError
from middleware.auth import get_current_user
from middleware.rate_limit import rate_limit
from services.langfuse_service import flush_query_trace
from services.query_history_service import list_recent, save_query_result, set_feedback

logger = logging.getLogger(__name__)

router = APIRouter()


def _agent_graph_config() -> dict[str, Any]:
    return {"recursion_limit": get_settings().agent_recursion_limit}


_RECURSION_USER_MESSAGE = (
    "The query could not be completed within the configured step limit (AGENT_RECURSION_LIMIT). "
    "Try simplifying your question."
)


def _build_query_result(final_state: dict[str, Any]) -> dict[str, Any]:
    return {
        "questionId": final_state["question_id"],
        "question": final_state["question"],
        "answer": final_state.get("answer") or final_state.get("error") or "An error occurred.",
        "sql": final_state.get("sql", ""),
        "rows": final_state.get("rows", []),
        "columns": final_state.get("columns", []),
        "chartType": final_state.get("chart_type", "table"),
        "chartData": final_state.get("chart_data", []),
        "tablesUsed": final_state.get("tables_used", []),
        "durationMs": int(sum(final_state.get("duration_ms", {}).values())),
    }


def _validate_question(q: str) -> str:
    text = q.strip()
    if len(text) < 3:
        raise HTTPException(
            status_code=400,
            detail={"error": "Question too short", "code": "INVALID_INPUT"},
        )
    if len(text) > 1000:
        raise HTTPException(
            status_code=400,
            detail={"error": "Question too long", "code": "INVALID_INPUT"},
        )
    return text


def _initial_state(
    question: str,
    user: User,
    question_id: uuid.UUID,
    *,
    conversation_context: str = "",
) -> AgentState:
    return {
        "question": question,
        "conversation_context": conversation_context.strip()[:4000],
        "user_id": str(user.id),
        "question_id": str(question_id),
        "intent": "",
        "filters": [],
        "relevant_tables": [],
        "sql": "",
        "sql_valid": False,
        "sql_retry_count": 0,
        "sql_validation_error": None,
        "rows": [],
        "columns": [],
        "answer": "",
        "chart_type": "table",
        "chart_data": [],
        "tables_used": [],
        "error": None,
        "steps": [],
        "duration_ms": {},
    }


async def _stream_events(
    question: str,
    current_user: User,
    *,
    conversation_context: str = "",
) -> StreamingResponse:
    qid = uuid.uuid4()
    initial_state = _initial_state(
        question,
        current_user,
        qid,
        conversation_context=conversation_context,
    )

    async def event_generator():
        emitted = 0
        last_snapshot: dict[str, Any] | None = None
        emitted_steps: list[dict[str, Any]] = []
        cfg = _agent_graph_config()

        try:
            async for snapshot in agent_graph.astream(initial_state, stream_mode="values", config=cfg):
                last_snapshot = dict(snapshot)
                steps = last_snapshot.get("steps", [])
                for i in range(emitted, len(steps)):
                    emitted_steps.append(dict(steps[i]))
                    yield f"data: {json.dumps(steps[i], default=str)}\n\n"
                    await asyncio.sleep(0)
                emitted = len(steps)
        except GraphRecursionError as exc:
            logger.warning("agent graph recursion limit reached: %s", exc)
            base = dict(last_snapshot) if last_snapshot else {**initial_state}
            base["error"] = _RECURSION_USER_MESSAGE
            base["answer"] = _RECURSION_USER_MESSAGE
            last_snapshot = base
            err_step = {
                "step": "validate_sql",
                "status": "error",
                "detail": _RECURSION_USER_MESSAGE,
            }
            emitted_steps.append(err_step)
            yield f"data: {json.dumps(err_step, default=str)}\n\n"
        except TypeError:
            last_snapshot = dict(await agent_graph.ainvoke(initial_state, config=cfg))
            steps = last_snapshot.get("steps", [])
            for i in range(emitted, len(steps)):
                emitted_steps.append(dict(steps[i]))
                yield f"data: {json.dumps(steps[i], default=str)}\n\n"
                await asyncio.sleep(0)
        except Exception as exc:  # noqa: BLE001
            logger.exception("agent stream failed: %s", exc)
            err_step = {
                "step": "execute_sql",
                "status": "error",
                "detail": "The query could not be completed. Try rephrasing your question.",
            }
            emitted_steps.append(err_step)
            yield f"data: {json.dumps(err_step)}\n\n"
            last_snapshot = {
                **initial_state,
                "error": "The query pipeline failed unexpectedly.",
                "answer": "Something went wrong while processing your question. Please try again.",
                "steps": emitted_steps,
            }

        if last_snapshot is None:
            try:
                last_snapshot = dict(await agent_graph.ainvoke(initial_state, config=cfg))
            except GraphRecursionError as exc:
                logger.warning("agent graph recursion limit (ainvoke fallback): %s", exc)
                last_snapshot = {
                    **initial_state,
                    "error": _RECURSION_USER_MESSAGE,
                    "answer": _RECURSION_USER_MESSAGE,
                }

        final_state = last_snapshot
        result = _build_query_result(final_state)

        try:
            await save_query_result(
                user_id=current_user.id,
                history_id=qid,
                question=question,
                sql=final_state.get("sql"),
                answer=final_state.get("answer") or final_state.get("error"),
                duration_ms=result.get("durationMs"),
            )
        except Exception as exc:  # noqa: BLE001
            logger.warning("query history save failed: %s", exc)

        flush_query_trace(
            trace_id=str(qid),
            user_id=str(current_user.id),
            question=question,
            steps=emitted_steps,
            output=result,
        )

        # Full step list for the client (same as accumulated state; survives any client-side merge gaps).
        final_steps = final_state.get("steps") if isinstance(final_state.get("steps"), list) else []
        if not final_steps:
            final_steps = emitted_steps

        done = {"done": True, "result": result, "steps": final_steps}
        yield f"data: {json.dumps(done, default=str)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/stream")
async def stream_query_get(
    q: str,
    current_user: User = Depends(get_current_user),
    _: None = Depends(rate_limit(max_calls=10, window_seconds=60)),
):
    question = _validate_question(q)
    return await _stream_events(question, current_user, conversation_context="")


class StreamBody(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    question: str = Field(..., min_length=3, max_length=1000)
    conversation_context: str = Field(default="", max_length=4000, alias="conversationContext")


@router.post("/stream")
async def stream_query_post(
    body: StreamBody,
    current_user: User = Depends(get_current_user),
    _: None = Depends(rate_limit(max_calls=10, window_seconds=60)),
):
    """POST alias for streaming (same SSE body as GET /query/stream)."""
    question = _validate_question(body.question)
    ctx = (body.conversation_context or "").strip()
    return await _stream_events(question, current_user, conversation_context=ctx[:4000])


@router.get("/history")
async def query_history(current_user: User = Depends(get_current_user)):
    return await list_recent(current_user.id, limit=20)


class FeedbackBody(BaseModel):
    value: Literal[1, -1]


@router.patch("/history/{history_id}/feedback")
async def query_feedback(
    history_id: uuid.UUID,
    body: FeedbackBody,
    current_user: User = Depends(get_current_user),
):
    ok = await set_feedback(history_id, current_user.id, body.value)
    if not ok:
        raise HTTPException(status_code=404, detail={"error": "Not found", "code": "NOT_FOUND"})
    return {"ok": True}
