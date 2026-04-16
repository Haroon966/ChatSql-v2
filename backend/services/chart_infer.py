"""Shared chart heuristics for agent visualization and report runs."""
from __future__ import annotations

from typing import Any


def infer_type(value: object) -> str:
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, (int, float)):
        return "number"
    if hasattr(value, "isoformat"):
        return "date"
    return "string"


def infer_columns_from_row(first_row: dict[str, Any]) -> list[dict[str, str]]:
    return [{"name": k, "type": infer_type(v)} for k, v in first_row.items()]


def infer_chart(rows: list[dict[str, Any]], columns: list[dict[str, Any]]) -> tuple[str, list[dict[str, Any]]]:
    if not rows:
        return "table", []

    num_cols = [c["name"] for c in columns if c.get("type") == "number"]
    str_cols = [c["name"] for c in columns if c.get("type") == "string"]
    date_cols = [c["name"] for c in columns if c.get("type") == "date"]

    if len(rows) == 1 and len(num_cols) == 1:
        return "number", [{"label": "value", "value": float(rows[0][num_cols[0]])}]
    if date_cols and num_cols:
        return "line", [{"label": str(r[date_cols[0]]), "value": float(r[num_cols[0]])} for r in rows]
    if str_cols and num_cols and len(rows) <= 6:
        return "pie", [{"label": str(r[str_cols[0]]), "value": float(r[num_cols[0]])} for r in rows]
    if str_cols and num_cols and len(rows) <= 12:
        return "bar", [{"label": str(r[str_cols[0]]), "value": float(r[num_cols[0]])} for r in rows]
    return "table", []
