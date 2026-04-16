import logging
import time
from typing import Any

from sqlalchemy import bindparam, text

from config import get_settings
from db.connection import get_db_connection

logger = logging.getLogger(__name__)

_schema_cache: dict[str, Any] | None = None
_schema_cache_key: str | None = None
_schema_cached_at: float = 0.0
CACHE_TTL = 300


def _qualified(schema: str, table: str) -> str:
    return f"{schema}.{table}"


def _simplify_pg_type(pg_type: str) -> str:
    pg_type_l = pg_type.lower()
    if any(t in pg_type_l for t in ["int", "serial", "numeric", "decimal", "float", "double", "real"]):
        return "number"
    if any(t in pg_type_l for t in ["date", "time", "timestamp", "interval"]):
        return "date"
    if "bool" in pg_type_l:
        return "boolean"
    return "string"


async def get_schema() -> dict[str, Any]:
    global _schema_cache, _schema_cache_key, _schema_cached_at

    settings = get_settings()
    schemas = settings.schema_introspection_list()
    key = ",".join(schemas)

    now = time.time()
    if (
        _schema_cache is not None
        and _schema_cache_key == key
        and (now - _schema_cached_at) < CACHE_TTL
    ):
        return _schema_cache

    schemas_param = bindparam("schemas", expanding=True)

    async with get_db_connection() as conn:
        tables_raw = (
            await conn.execute(
                text(
                    """
            SELECT
                t.table_schema,
                t.table_name,
                COALESCE(s.n_live_tup, 0) AS row_count
            FROM information_schema.tables t
            LEFT JOIN pg_stat_user_tables s
                ON s.schemaname = t.table_schema AND s.relname = t.table_name
            WHERE t.table_schema IN :schemas
              AND t.table_type IN ('BASE TABLE', 'VIEW', 'MATERIALIZED VIEW')
            ORDER BY t.table_schema, t.table_name
            """
                ).bindparams(schemas_param),
                {"schemas": schemas},
            )
        ).mappings().all()

        columns_raw = (
            await conn.execute(
                text(
                    """
            SELECT
                c.table_schema,
                c.table_name,
                c.column_name,
                c.data_type,
                c.is_nullable,
                c.column_default,
                CASE WHEN pk.column_name IS NOT NULL THEN true ELSE false END AS is_primary_key
            FROM information_schema.columns c
            LEFT JOIN (
                SELECT kcu.table_schema, kcu.table_name, kcu.column_name
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                    ON tc.constraint_name = kcu.constraint_name
                    AND tc.table_schema = kcu.table_schema
                WHERE tc.constraint_type = 'PRIMARY KEY'
                  AND tc.table_schema IN :schemas
            ) pk ON pk.table_schema = c.table_schema
                AND pk.table_name = c.table_name
                AND pk.column_name = c.column_name
            WHERE c.table_schema IN :schemas
            ORDER BY c.table_schema, c.table_name, c.ordinal_position
            """
                ).bindparams(schemas_param),
                {"schemas": schemas},
            )
        ).mappings().all()

        fks_raw = (
            await conn.execute(
                text(
                    """
            SELECT
                src.table_schema AS source_schema,
                src.table_name AS source_table,
                src.column_name AS source_column,
                tgt.table_schema AS target_schema,
                tgt.table_name AS target_table,
                tgt.column_name AS target_column
            FROM information_schema.referential_constraints rc
            JOIN information_schema.key_column_usage src
                ON src.constraint_catalog = rc.constraint_catalog
                AND src.constraint_schema = rc.constraint_schema
                AND src.constraint_name = rc.constraint_name
            JOIN information_schema.key_column_usage tgt
                ON tgt.constraint_catalog = rc.unique_constraint_catalog
                AND tgt.constraint_schema = rc.unique_constraint_schema
                AND tgt.constraint_name = rc.unique_constraint_name
                AND tgt.ordinal_position = src.ordinal_position
            WHERE rc.constraint_schema IN :schemas
            """
                ).bindparams(schemas_param),
                {"schemas": schemas},
            )
        ).mappings().all()

    fk_map: dict[str, dict[str, dict[str, str]]] = {}
    for fk in fks_raw:
        q_src = _qualified(fk["source_schema"], fk["source_table"])
        tgt = _qualified(fk["target_schema"], fk["target_table"])
        fk_map.setdefault(q_src, {})[fk["source_column"]] = {
            "referencesTable": tgt,
            "referencesColumn": fk["target_column"],
        }

    col_map: dict[str, list[dict[str, Any]]] = {}
    for col in columns_raw:
        q_tbl = _qualified(col["table_schema"], col["table_name"])
        fk_info = fk_map.get(q_tbl, {}).get(col["column_name"], {})
        col_map.setdefault(q_tbl, []).append(
            {
                "name": col["column_name"],
                "type": _simplify_pg_type(col["data_type"]),
                "sqlType": col["data_type"],
                "nullable": col["is_nullable"] == "YES",
                "columnDefault": None if col["column_default"] is None else str(col["column_default"]),
                "isPrimaryKey": bool(col["is_primary_key"]),
                "isForeignKey": bool(fk_info),
                **fk_info,
            }
        )

    tables: list[dict[str, Any]] = []
    for t in tables_raw:
        sch, nm = t["table_schema"], t["table_name"]
        q = _qualified(sch, nm)
        tables.append(
            {
                "schema": sch,
                "name": nm,
                "qualifiedName": q,
                "rowCount": int(t["row_count"] or 0),
                "columns": col_map.get(q, []),
            }
        )

    qual_set = {_qualified(t["table_schema"], t["table_name"]) for t in tables_raw}
    relationships = [
        {
            "id": (
                f"{fk['source_schema']}.{fk['source_table']}.{fk['source_column']}"
                f"->{fk['target_schema']}.{fk['target_table']}.{fk['target_column']}"
            ),
            "sourceTable": _qualified(fk["source_schema"], fk["source_table"]),
            "sourceColumn": fk["source_column"],
            "targetTable": _qualified(fk["target_schema"], fk["target_table"]),
            "targetColumn": fk["target_column"],
        }
        for fk in fks_raw
        if _qualified(fk["source_schema"], fk["source_table"]) in qual_set
        and _qualified(fk["target_schema"], fk["target_table"]) in qual_set
    ]

    _schema_cache = {"tables": tables, "relationships": relationships}
    _schema_cache_key = key
    _schema_cached_at = time.time()
    logger.info(
        "Schema cached: %s tables, %s relationships (schemas=%s)",
        len(tables),
        len(relationships),
        key,
    )
    return _schema_cache
