"""Schema-aware checks for whether the Vanna vector store likely has DDL indexed."""

from __future__ import annotations

import logging
from typing import Any

logger = logging.getLogger(__name__)


def build_vanna_readiness_probe_from_tables(
    tables: list[dict[str, Any]],
    *,
    max_chars: int = 480,
) -> str:
    """
    Build a probe string from introspected table names so `get_related_ddl` reflects
    this deployment's schema (not a hard-coded demo phrase).
    """
    names: list[str] = []
    seen: set[str] = set()
    for t in tables:
        q = str(t.get("qualifiedName") or "").strip()
        bare = str(t.get("name") or "").strip()
        for label in (q, bare):
            if not label:
                continue
            key = label.casefold()
            if key in seen:
                continue
            seen.add(key)
            names.append(label)
    names.sort(key=str.casefold)
    parts: list[str] = []
    total = 0
    for n in names:
        piece = n.replace(".", " ")
        add = len(piece) if not parts else len(piece) + 1
        if total + add > max_chars:
            break
        parts.append(piece)
        total += add
    if parts:
        return " ".join(parts)
    logger.warning("build_vanna_readiness_probe_from_tables: no table labels; using generic probe")
    return "database tables columns schema"
