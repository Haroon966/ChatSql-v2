import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text

from config import get_settings
from db.connection import get_db_connection
from db.introspect import get_schema
from db.models import User
from middleware.auth import get_current_user

router = APIRouter()

_SAFE_IDENT = re.compile(r"^[a-z_][a-z0-9_]*$")


def _parse_qualified_table(param: str) -> tuple[str, str]:
    """Return (schema, table_name) from 'table' or 'schema.table'."""
    raw = param.strip()
    if not raw:
        raise HTTPException(
            status_code=400,
            detail={"error": "Invalid table name", "code": "INVALID_INPUT"},
        )
    if "." in raw:
        schema, name = raw.split(".", 1)
        if not name or "." in name:
            raise HTTPException(
                status_code=400,
                detail={"error": "Invalid table name", "code": "INVALID_INPUT"},
            )
    else:
        schema, name = "public", raw

    if not (_SAFE_IDENT.match(schema) and _SAFE_IDENT.match(name)):
        raise HTTPException(
            status_code=400,
            detail={"error": "Invalid table name", "code": "INVALID_INPUT"},
        )
    allowed = set(get_settings().schema_introspection_list())
    if schema not in allowed:
        raise HTTPException(
            status_code=400,
            detail={"error": "Schema not allowed for introspection", "code": "INVALID_INPUT"},
        )
    return schema, name


@router.get("/")
async def schema(current_user: User = Depends(get_current_user)):
    _ = current_user
    return await get_schema()


@router.get("/tables/{table_ref:path}/sample")
async def table_sample(table_ref: str, current_user: User = Depends(get_current_user)):
    """First 5 rows for side-panel preview. table_ref is 'name' or 'schema.name'."""
    _ = current_user
    schema, table_name = _parse_qualified_table(table_ref)

    async with get_db_connection() as conn:
        chk = await conn.execute(
            text(
                """
                SELECT 1 FROM information_schema.tables
                WHERE table_schema = :schema AND table_name = :name
                  AND table_type IN ('BASE TABLE', 'VIEW', 'MATERIALIZED VIEW')
                LIMIT 1
                """
            ),
            {"schema": schema, "name": table_name},
        )
        if chk.scalar_one_or_none() is None:
            raise HTTPException(
                status_code=404,
                detail={"error": "Table not found", "code": "NOT_FOUND"},
            )

        # Identifiers validated by _SAFE_IDENT; safe as unquoted SQL identifiers.
        result = await conn.execute(text(f"SELECT * FROM {schema}.{table_name} LIMIT 5"))
        rows = [dict(r) for r in result.mappings().all()]

        if rows:
            columns = [{"name": k, "type": "string"} for k in rows[0].keys()]
        else:
            col_rows = (
                await conn.execute(
                    text(
                        """
                        SELECT column_name, data_type
                        FROM information_schema.columns
                        WHERE table_schema = :schema AND table_name = :name
                        ORDER BY ordinal_position
                        """
                    ),
                    {"schema": schema, "name": table_name},
                )
            ).mappings().all()
            columns = [{"name": r["column_name"], "type": r["data_type"]} for r in col_rows]

    return {"rows": rows, "columns": columns}
