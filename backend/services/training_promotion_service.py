"""Admin: promote (question, SQL) pairs from query history into Vanna + optional JSON file."""
from __future__ import annotations

import asyncio
import json
import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import desc, func, select

from config import get_settings
from db.connection import get_db_session
from db.models import QueryHistory, User, UserRole
from services.report_execution import UnsafeSqlError, assert_readonly_sql
from services.vanna_service import get_vanna

logger = logging.getLogger(__name__)


def _require_admin(user: User) -> None:
    if user.role != UserRole.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": "Admin role required", "code": "FORBIDDEN"},
        )


def _iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo:
        return dt.isoformat()
    return dt.replace(tzinfo=timezone.utc).isoformat()


def _candidate_dict(
    qh: QueryHistory,
    user_email: str,
) -> dict[str, Any]:
    return {
        "id": str(qh.id),
        "userId": str(qh.user_id),
        "userEmail": user_email,
        "question": qh.question,
        "sql": qh.sql or "",
        "feedback": qh.feedback,
        "createdAt": _iso(qh.created_at) or "",
        "promotedAt": _iso(qh.promoted_at),
    }


def _history_filters(
    *,
    feedback: int | None,
    unpromoted_only: bool,
) -> list[Any]:
    conds: list[Any] = [
        QueryHistory.feedback.isnot(None),
        QueryHistory.sql.isnot(None),
        QueryHistory.sql != "",
    ]
    if feedback is not None:
        conds.append(QueryHistory.feedback == feedback)
    if unpromoted_only:
        conds.append(QueryHistory.promoted_at.is_(None))
    return conds


async def list_training_candidates(
    *,
    feedback: int | None,
    unpromoted_only: bool,
    limit: int,
    offset: int,
) -> tuple[list[dict[str, Any]], int]:
    conds = _history_filters(feedback=feedback, unpromoted_only=unpromoted_only)
    async with get_db_session() as session:
        total = int((await session.execute(select(func.count()).select_from(QueryHistory).where(*conds))).scalar_one())
        stmt = (
            select(QueryHistory, User.email)
            .join(User, QueryHistory.user_id == User.id)
            .where(*conds)
            .order_by(desc(QueryHistory.created_at))
            .limit(limit)
            .offset(offset)
        )
        result = await session.execute(stmt)
        rows = result.all()

    out = [_candidate_dict(qh, email) for qh, email in rows]
    return out, total


async def export_training_pairs(
    *,
    feedback: int | None,
    unpromoted_only: bool,
    max_rows: int = 500,
) -> list[dict[str, str]]:
    items, _ = await list_training_candidates(
        feedback=feedback,
        unpromoted_only=unpromoted_only,
        limit=max_rows,
        offset=0,
    )
    return [{"question": r["question"], "sql": r["sql"]} for r in items if r.get("sql")]


async def promote_history_to_vanna(
    *,
    history_id: uuid.UUID,
    sql: str,
    question_override: str | None,
    admin: User,
) -> dict[str, Any]:
    _require_admin(admin)

    try:
        safe_sql = assert_readonly_sql(sql)
    except UnsafeSqlError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": str(exc), "code": "INVALID_SQL"},
        ) from exc

    async with get_db_session() as session:
        qh = await session.get(QueryHistory, history_id)
        if qh is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"error": "History entry not found", "code": "NOT_FOUND"},
            )
        stored_question = qh.question

    q_override = (question_override or "").strip()
    question = q_override if len(q_override) >= 3 else stored_question.strip()
    if len(question) < 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "Question too short", "code": "INVALID_INPUT"},
        )

    def _train() -> None:
        vn = get_vanna()
        logger.info("Vanna train(question=…) for history_id=%s", history_id)
        vn.train(question=question, sql=safe_sql)

    try:
        await asyncio.to_thread(_train)
    except Exception as exc:  # noqa: BLE001
        logger.exception("Vanna train failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={"error": "Vanna training failed", "code": "VANNA_TRAIN_FAILED"},
        ) from exc

    now = datetime.now(timezone.utc)
    async with get_db_session() as session:
        row = await session.get(QueryHistory, history_id)
        if row is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"error": "History entry not found", "code": "NOT_FOUND"},
            )
        row.promoted_at = now
        row.sql = safe_sql
        await session.commit()

    settings = get_settings()
    raw_path = (settings.vanna_training_pairs_path or "").strip()
    if raw_path:
        path = Path(raw_path).expanduser()
        try:
            _append_pair_json_file(path, question, safe_sql)
        except OSError as exc:
            logger.warning("Could not append training pair to %s: %s", path, exc)

    return {"ok": True, "promotedAt": _iso(now)}


def _append_pair_json_file(path: Path, question: str, sql: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    data: list[Any] = []
    if path.is_file():
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(raw, list):
                data = raw
        except (OSError, json.JSONDecodeError):
            data = []
    data.append({"question": question, "sql": sql})
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
