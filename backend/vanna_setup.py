"""
Train Vanna on the current database schema + domain Q&A pairs.

Run (from /backend with .env configured):
  python vanna_setup.py

Q&A pairs default to backend/data/vanna_training_pairs.json (demo domain).
Override with VANNA_TRAINING_PAIRS_PATH pointing at a JSON array of
{"question":"...","sql":"..."} for your database.
"""

from __future__ import annotations

import asyncio
import json
import logging
from pathlib import Path

from config import get_settings
from db.introspect import get_schema
from services.vanna_service import clear_vanna_cache, get_vanna

logger = logging.getLogger(__name__)

_DEFAULT_PAIRS_FILE = Path(__file__).resolve().parent / "data" / "vanna_training_pairs.json"


def load_training_pairs() -> list[tuple[str, str]]:
    """
    Load (question, sql) pairs from VANNA_TRAINING_PAIRS_PATH, or bundled default JSON.
    Malformed rows are skipped with a warning.
    """
    settings = get_settings()
    raw_path = (settings.vanna_training_pairs_path or "").strip()
    path = Path(raw_path).expanduser() if raw_path else _DEFAULT_PAIRS_FILE
    if not path.is_file():
        if raw_path:
            logger.warning("VANNA_TRAINING_PAIRS_PATH is set but file not found: %s — no Q&A training", path)
        else:
            logger.warning("Default training pairs file missing: %s — no Q&A training", path)
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        logger.error("Could not read training pairs from %s: %s", path, exc)
        return []
    if not isinstance(data, list):
        logger.error("Training pairs JSON must be an array of objects; got %s", type(data).__name__)
        return []
    out: list[tuple[str, str]] = []
    for i, row in enumerate(data):
        if not isinstance(row, dict):
            logger.warning("Training pairs[%s]: skip non-object", i)
            continue
        q = str(row.get("question", "")).strip()
        sql = str(row.get("sql", "")).strip()
        if not q or not sql:
            logger.warning("Training pairs[%s]: skip empty question/sql", i)
            continue
        out.append((q, sql))
    logger.info("Loaded %s Q&A training pair(s) from %s", len(out), path)
    return out


def _build_ddl(table: dict) -> str:
    cols = table.get("columns", [])
    lines: list[str] = [f"CREATE TABLE {table['name']} ("]
    col_parts: list[str] = []
    for col in cols:
        pk = " PRIMARY KEY" if col.get("isPrimaryKey") else ""
        fk = ""
        if col.get("isForeignKey") and col.get("referencesTable") and col.get("referencesColumn"):
            fk = f" REFERENCES {col['referencesTable']}({col['referencesColumn']})"
        col_parts.append(f"  {col['name']} {str(col['type']).upper()}{pk}{fk}")
    lines.append(",\n".join(col_parts))
    lines.append(");")
    return "\n".join(lines)


async def train_vanna_on_schema(*, clear_vanna_cache_first: bool = True) -> None:
    logging.basicConfig(level=logging.INFO)

    schema = await get_schema()
    if clear_vanna_cache_first:
        clear_vanna_cache()
    vn = get_vanna()

    for table in schema["tables"]:
        ddl = _build_ddl(table)
        logger.info("Training DDL for %s", table["name"])
        vn.train(ddl=ddl)

    pairs = load_training_pairs()
    for question, sql in pairs:
        logger.info("Training Q&A: %s", question)
        vn.train(question=question, sql=sql)

    logger.info(
        "Vanna training complete (%s tables, %s Q&A pairs)",
        len(schema["tables"]),
        len(pairs),
    )


def main() -> None:
    asyncio.run(train_vanna_on_schema())


if __name__ == "__main__":
    main()
