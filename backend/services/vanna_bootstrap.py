"""Ensure Vanna has DDL/Q&A in pgvector so NL→SQL matches the real schema."""

from __future__ import annotations

import asyncio
import logging
import os

from config import get_settings
from db.introspect import get_schema
from services.vanna_readiness import build_vanna_readiness_probe_from_tables

logger = logging.getLogger(__name__)


def _has_llm_for_vanna() -> bool:
    s = get_settings()
    return bool(s.anthropic_api_key) or bool(s.groq_api_key.strip())


async def ensure_vanna_trained() -> None:
    """
    If an LLM key is configured and the vector store has no DDL context yet,
    train from the current schema + Q&A pairs (see vanna_setup.py).

    Readiness uses a probe built from introspected table names (not a fixed demo phrase).
    Set VANNA_FORCE_STARTUP_TRAIN=true to re-embed after schema changes without clearing the store manually.
    """
    if os.getenv("VANNA_SKIP_STARTUP_TRAIN", "").lower() in ("1", "true", "yes"):
        logger.info("Skipping Vanna startup training (VANNA_SKIP_STARTUP_TRAIN is set)")
        return

    if not _has_llm_for_vanna():
        logger.info("No ANTHROPIC_API_KEY or GROQ_API_KEY; skipping Vanna training")
        return

    settings = get_settings()
    try:
        schema = await get_schema()
    except Exception:
        logger.exception("Could not introspect schema; skipping Vanna startup training")
        return

    tables = schema.get("tables") or []
    if not tables:
        logger.info("Introspected schema has no tables; skipping Vanna training")
        return

    if settings.vanna_force_startup_train:
        logger.info("VANNA_FORCE_STARTUP_TRAIN: clearing Vanna cache and re-running DDL + Q&A training")
        from vanna_setup import train_vanna_on_schema

        await train_vanna_on_schema(clear_vanna_cache_first=True)
        logger.info("Vanna forced startup training finished")
        return

    probe = build_vanna_readiness_probe_from_tables(tables)

    def _related_ddl_hits_count(q: str) -> int:
        from services.vanna_service import get_vanna

        vn = get_vanna()
        return len(vn.get_related_ddl(q))

    try:
        n = await asyncio.to_thread(_related_ddl_hits_count, probe)
    except Exception:
        logger.exception("Vanna readiness check failed; will attempt training")
        n = 0

    if n > 0:
        logger.info(
            "Vanna vector store already populated (probe hit count=%s for current schema tables); skipping training",
            n,
        )
        return

    logger.info("Vanna vector store empty or unreadable for this schema; running DDL + Q&A training...")
    from vanna_setup import train_vanna_on_schema

    await train_vanna_on_schema(clear_vanna_cache_first=False)
    logger.info("Vanna startup training finished")
