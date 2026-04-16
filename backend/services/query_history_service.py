from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import desc, select, update

from agent.answer_prompts import answer_preview_plain

from db.connection import get_db_session
from db.models import QueryHistory


async def save_query_result(
    *,
    user_id: uuid.UUID,
    history_id: uuid.UUID,
    question: str,
    sql: str | None,
    answer: str | None,
    duration_ms: int | None,
) -> None:
    async with get_db_session() as session:
        row = QueryHistory(
            id=history_id,
            user_id=user_id,
            question=question,
            sql=sql,
            answer=answer,
            feedback=None,
            duration_ms=duration_ms,
        )
        session.add(row)
        await session.commit()


async def list_recent(user_id: uuid.UUID, limit: int = 20) -> list[dict[str, Any]]:
    async with get_db_session() as session:
        result = await session.execute(
            select(QueryHistory)
            .where(QueryHistory.user_id == user_id)
            .order_by(desc(QueryHistory.created_at))
            .limit(limit),
        )
        rows = result.scalars().all()
    out: list[dict[str, Any]] = []
    for r in rows:
        out.append(
            {
                "id": str(r.id),
                "question": r.question,
                "answerPreview": answer_preview_plain(r.answer, max_len=200),
                "sqlPreview": (r.sql or "")[:120],
                "createdAt": r.created_at.isoformat() if r.created_at else "",
            },
        )
    return out


async def set_feedback(history_id: uuid.UUID, user_id: uuid.UUID, value: int) -> bool:
    if value not in (1, -1):
        return False
    async with get_db_session() as session:
        res = await session.execute(
            update(QueryHistory)
            .where(QueryHistory.id == history_id, QueryHistory.user_id == user_id)
            .values(feedback=value),
        )
        await session.commit()
        return (res.rowcount or 0) > 0
