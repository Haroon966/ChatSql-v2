import json
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, ConfigDict, Field

from db.models import User, UserRole
from middleware.auth import get_current_user
from services.training_promotion_service import (
    export_training_pairs,
    list_training_candidates,
    promote_history_to_vanna,
)

router = APIRouter(prefix="/query/training", tags=["training"])


def require_admin(current_user: Annotated[User, Depends(get_current_user)]) -> User:
    if current_user.role != UserRole.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": "Admin role required", "code": "FORBIDDEN"},
        )
    return current_user


AdminUser = Annotated[User, Depends(require_admin)]


def _parse_feedback(feedback: int | None) -> int | None:
    if feedback is None:
        return None
    if feedback not in (-1, 1):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "feedback must be -1 or 1", "code": "INVALID_INPUT"},
        )
    return feedback


@router.get("/candidates")
async def training_candidates(
    _admin: AdminUser,
    feedback: int | None = Query(default=None),
    unpromoted_only: bool = True,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    """Admin: list query_history rows with feedback + SQL (for Vanna promotion review)."""
    fb = _parse_feedback(feedback)
    items, total = await list_training_candidates(
        feedback=fb,
        unpromoted_only=unpromoted_only,
        limit=limit,
        offset=offset,
    )
    return {"items": items, "total": total}


@router.get("/export")
async def training_export(
    _admin: AdminUser,
    feedback: int | None = Query(default=None),
    unpromoted_only: bool = True,
):
    """Admin: download JSON array of {question, sql} for GitOps / offline merge."""
    fb = _parse_feedback(feedback)
    pairs = await export_training_pairs(
        feedback=fb,
        unpromoted_only=unpromoted_only,
        max_rows=500,
    )
    body = json.dumps(pairs, indent=2, ensure_ascii=False) + "\n"
    return Response(
        content=body,
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="training-export.json"'},
    )


class PromoteBody(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    history_id: uuid.UUID = Field(alias="historyId")
    sql: str = Field(min_length=1, max_length=50_000)
    question: str | None = Field(default=None, max_length=2000)


@router.post("/promote")
async def training_promote(
    body: PromoteBody,
    _admin: AdminUser,
):
    """Admin: validate read-only SQL, train Vanna on (question, sql), mark history promoted."""
    return await promote_history_to_vanna(
        history_id=body.history_id,
        sql=body.sql,
        question_override=body.question,
        admin=_admin,
    )
