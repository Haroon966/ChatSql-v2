from __future__ import annotations

import operator
from typing import Annotated, Any, Literal, TypedDict


def merge_dict(left: dict[str, float] | None, right: dict[str, float] | None) -> dict[str, float]:
    left = left or {}
    right = right or {}
    return {**left, **right}


class AgentState(TypedDict):
    question: str
    """Condensed prior Q/A from the chat UI; appended to NL prompts for follow-up questions."""
    conversation_context: str
    user_id: str
    question_id: str

    intent: str
    filters: list[str]
    relevant_tables: list[str]
    sql: str
    sql_valid: bool
    sql_retry_count: int
    sql_validation_error: str | None

    rows: list[dict[str, Any]]
    columns: list[dict[str, str]]
    answer: str
    chart_type: Literal["bar", "line", "pie", "table", "number"]
    chart_data: list[dict[str, Any]]
    tables_used: list[str]
    error: str | None

    steps: Annotated[list[dict[str, Any]], operator.add]
    duration_ms: Annotated[dict[str, float], merge_dict]
