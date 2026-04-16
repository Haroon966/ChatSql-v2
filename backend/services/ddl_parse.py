"""Extract relation names from CREATE TABLE DDL returned by Vanna."""

from __future__ import annotations

import re

# Name: quoted "id", bracketed [id], bare id; optional schema.name (any combo).
_PART = r'(?:"[^"]+"|`[^`]+`|\[[^\]]+\]|[a-zA-Z_][\w$]*)'
_CREATE_TABLE_HEAD = re.compile(
    rf"(?is)CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?P<ident>{_PART}(?:\s*\.\s*{_PART})?)\s*\(",
)


def _strip_sql_identifier(raw: str) -> str:
    s = raw.strip()
    if len(s) >= 2 and s[0] == s[-1] == '"':
        return s[1:-1].replace('""', '"')
    if len(s) >= 2 and s[0] == s[-1] == "`":
        return s[1:-1]
    if len(s) >= 2 and s[0] == "[" and s[-1] == "]":
        return s[1:-1]
    return s


def relation_name_from_vanna_ddl_chunk(chunk: str) -> str | None:
    """
    Best-effort table/relation id from a Vanna DDL string.
    Tries strict CREATE TABLE parsing, then a coarse prefix split for odd formats.
    """
    parsed = parse_create_table_relation_name(chunk)
    if parsed:
        return parsed
    if not chunk or not str(chunk).strip():
        return None
    coarse = str(chunk).split("(")[0].replace("CREATE TABLE", "").strip()
    return coarse or None


def parse_create_table_relation_name(ddl: str) -> str | None:
    """
    Return a single relation identifier (schema.table or table) from DDL text.
    None if no recognizable CREATE TABLE ... ( pattern.
    """
    if not ddl or not str(ddl).strip():
        return None
    m = _CREATE_TABLE_HEAD.search(str(ddl))
    if not m:
        return None
    ident = m.group("ident").strip()
    parts = re.split(r"\s*\.\s*", ident, maxsplit=1)
    cleaned = [_strip_sql_identifier(p) for p in parts if p.strip()]
    if not cleaned:
        return None
    return ".".join(cleaned)
