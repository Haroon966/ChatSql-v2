"""Read-only SQL execution for saved reports and previews."""
from __future__ import annotations

import json
import re
from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.engine import RowMapping

from db.connection import get_db_connection


class UnsafeSqlError(ValueError):
    pass


def _strip_trailing_semicolon(sql: str) -> str:
    return sql.strip().rstrip(";")


def assert_readonly_sql(sql: str) -> str:
    """Validate single-statement SELECT/WITH. Returns trimmed SQL (no trailing semicolon)."""
    raw = sql.strip()
    if not raw:
        raise UnsafeSqlError("SQL is empty")

    lowered = raw.lower()
    if lowered.startswith("explain"):
        raise UnsafeSqlError("EXPLAIN is not allowed for reports")

    if not (lowered.startswith("select") or lowered.startswith("with")):
        raise UnsafeSqlError("Only SELECT or WITH queries are allowed")

    inner = _strip_trailing_semicolon(raw)
    if ";" in inner:
        raise UnsafeSqlError("Multiple statements are not allowed")

    forbidden = (
        "insert ",
        "update ",
        "delete ",
        "drop ",
        "alter ",
        "create ",
        "truncate ",
        "grant ",
        "revoke ",
        "call ",
        "execute ",
    )
    check = lowered.replace("\n", " ")
    for token in forbidden:
        if token in check:
            raise UnsafeSqlError(f"Forbidden keyword in query: {token.strip()}")

    return inner


def _sql_with_row_limit(sql: str, limit: int = 5000) -> str:
    s = sql.strip().rstrip(";")
    if re.search(r"\blimit\s+\d+\s*$", s, re.I):
        return s
    return f"{s} LIMIT {limit}"


def _jsonable_value(v: Any) -> Any:
    if v is None:
        return None
    if isinstance(v, (str, int, float, bool)):
        return v
    if isinstance(v, Decimal):
        return float(v)
    if isinstance(v, UUID):
        return str(v)
    if hasattr(v, "isoformat"):
        return v.isoformat()
    return str(v)


def serialize_row(row: RowMapping | dict[str, Any]) -> dict[str, Any]:
    d = dict(row)
    return {k: _jsonable_value(v) for k, v in d.items()}


async def execute_readonly_select(sql: str) -> tuple[list[dict[str, Any]], list[dict[str, str]], str | None]:
    """
    Run validated read-only SQL. Returns (rows, columns, error_message).
    columns are {name, type} using chart_infer.infer_type on first row.
    """
    from services.chart_infer import infer_columns_from_row

    try:
        safe = assert_readonly_sql(sql)
    except UnsafeSqlError as exc:
        return [], [], str(exc)

    sql_exec = _sql_with_row_limit(safe)

    async with get_db_connection() as conn:
        try:
            result = await conn.execute(text(sql_exec))
            rows_raw = result.mappings().all()
            if not rows_raw:
                return [], [], None
            first = dict(rows_raw[0])
            columns_out = infer_columns_from_row(first)
            rows_out = [serialize_row(r) for r in rows_raw]
            return rows_out, columns_out, None
        except Exception as exc:  # noqa: BLE001
            return [], [], f"Query failed: {exc}"


def rows_columns_to_json(rows: list[dict[str, Any]], columns: list[dict[str, str]]) -> tuple[str, str]:
    return json.dumps(rows, default=str), json.dumps(columns)
