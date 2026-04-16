from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from typing import Any

from sqlalchemy import text

from agent.answer_prompts import (
    FORMAT_RESPONSE_SYSTEM,
    format_response_extra_user_lines,
)
from agent.state import AgentState
from config import get_settings
from db.connection import get_db_connection
from db.introspect import get_schema
from services.agent_llm import chat_completion_text, has_any_llm
from services.chart_infer import infer_chart, infer_columns_from_row
from services.ddl_parse import relation_name_from_vanna_ddl_chunk
from services.vanna_service import get_vanna

logger = logging.getLogger(__name__)

_GENERIC_TRY_AGAIN = (
    "I couldn't match your question to the trained schema yet. "
    "Ask about tables that exist in your data database, or run `python vanna_setup.py` "
    "after checking SCHEMA_INTROSPECTION_SCHEMAS. Example: \"How many rows in <your_table>?\""
)


def _generate_sql_user_error(exc: BaseException) -> tuple[str, str]:
    """
    Map exceptions to (answer_text, step_detail). step_detail is shown in the chat steps UI.
    """
    settings = get_settings()
    dev = settings.environment == "development"
    raw = str(exc).strip()
    # Always surface the provider/Vanna error in the step row (truncated); avoids silent failures.
    detail = (raw[:400] + "…") if len(raw) > 400 else (raw or "SQL generation failed")

    if isinstance(exc, ValueError) and "Generated non-SELECT" in raw:
        return (
            "The model returned SQL we cannot run (only read-only SELECT is allowed). Try a simpler question.",
            detail,
        )

    if isinstance(exc, ValueError) and (
        "single read-only statement" in raw or "multiple statements" in raw.lower()
    ):
        return (
            "The model returned SQL we cannot run (only one read-only SELECT or WITH query is allowed). "
            "Try a simpler question.",
            detail,
        )

    if "extension \"vector\" is not available" in raw.lower() or (
        "featurenotsupported" in raw.lower() and "vector" in raw.lower()
    ):
        return (
            "Your Postgres server does not have the pgvector extension (needed for Vanna embeddings on Postgres). "
            "Fix options: (1) Use default VANNA_VECTOR_BACKEND=auto — the API falls back to on-disk ChromaDB "
            "when pgvector is missing; install the `chromadb` package and restart. "
            "(2) Install pgvector on the server (e.g. `postgresql-16-pgvector` on Debian/Ubuntu). "
            "(3) Point VANNA_VECTOR_DATABASE_URL at a Postgres that has the extension (e.g. docker `pgvector/pgvector`). "
            "(4) Set VANNA_VECTOR_BACKEND=chromadb to skip Postgres for embeddings entirely.",
            detail,
        )

    if isinstance(exc, RuntimeError) and (
        "GROQ_API_KEY" in raw or "ANTHROPIC_API_KEY" in raw or "natural-language SQL" in raw
    ):
        return (
            "Natural-language SQL is turned off: set ANTHROPIC_API_KEY or GROQ_API_KEY in backend/.env "
            "and restart the API.",
            detail,
        )

    name = type(exc).__name__
    if name in ("AuthenticationError", "APIError", "RateLimitError", "APIConnectionError", "BadRequestError"):
        return (
            "The LLM provider rejected the request (bad key, rate limit, or network). "
            "Check GROQ_API_KEY / ANTHROPIC_API_KEY and GROQ_MODEL, then restart the backend.",
            detail,
        )

    status = getattr(exc, "status_code", None)
    if status == 401:
        return ("LLM authentication failed. Verify API keys in backend/.env.", detail)

    if dev:
        return (f"{_GENERIC_TRY_AGAIN} [{name}: {raw[:200]}]", detail)
    return (_GENERIC_TRY_AGAIN, detail)


def _parse_llm_json(text: str) -> dict[str, Any]:
    """Parse JSON from an LLM reply, allowing fences and extra prose around the object."""
    t = text.strip()
    if t.startswith("```"):
        t = re.sub(r"^```(?:json)?\s*", "", t, flags=re.I)
        t = re.sub(r"\s*```\s*$", "", t)
    t = t.strip()
    attempts: list[str] = [t]
    a, b = t.find("{"), t.rfind("}")
    if a != -1 and b > a:
        attempts.append(t[a : b + 1])
    for piece in attempts:
        try:
            out = json.loads(piece)
            if isinstance(out, dict):
                return out
        except json.JSONDecodeError:
            continue
    raise ValueError("Could not parse JSON from LLM response")


def _is_read_only_select(sql: str) -> bool:
    """True for SELECT or WITH … SELECT (CTEs); rejects DML/DDL."""
    s = sql.strip()
    if not s:
        return False
    u = s.upper()
    return u.startswith("SELECT") or u.startswith("WITH")


_MULTI_STATEMENT_RE = re.compile(
    r";\s*(?:select|with|insert|update|delete|drop|create|alter|truncate|grant|revoke|copy|execute)\b",
    re.I | re.DOTALL,
)


def _normalize_generated_sql(sql: str) -> str:
    """Trim whitespace and a trailing semicolon."""
    return str(sql).strip().rstrip(";").strip()


def _reject_multi_statement_sql(sql: str) -> None:
    """Block obvious `SELECT ...; DROP ...` style payloads before EXPLAIN/execute."""
    if _MULTI_STATEMENT_RE.search(sql):
        raise ValueError(
            "Generated SQL must be a single read-only statement (multiple statements or chained commands are not allowed)."
        )


def _sql_with_row_limit(sql: str, limit: int = 500) -> str:
    s = sql.strip().rstrip(";")
    if re.search(r"\blimit\s+", s, re.I):
        return s
    return f"{s} LIMIT {limit}"


def _truncate_detail(text: str, max_len: int = 500) -> str:
    t = text.strip()
    if len(t) <= max_len:
        return t
    return t[: max_len - 1] + "…"


_ALLOWED_INTENTS = frozenset(
    {"count", "list", "trend", "comparison", "diagram", "unknown"}
)
_INTENT_SYNONYMS: dict[str, str] = {
    "counting": "count",
    "aggregate": "count",
    "how many": "count",
    "listing": "list",
    "ranking": "list",
    "top n": "list",
    "compare": "comparison",
    "versus": "comparison",
    "vs": "comparison",
    "breakdown": "comparison",
    "time series": "trend",
    "over time": "trend",
    "histogram": "trend",
    "flowchart": "diagram",
    "visualization": "diagram",
    "visualisation": "diagram",
    "relationship map": "diagram",
}


def _normalize_intent(raw: str) -> str:
    """Map classifier output to a stable intent label for downstream prompts."""
    s = (raw or "").strip().lower()
    if s in _ALLOWED_INTENTS:
        return s
    if s in _INTENT_SYNONYMS:
        return _INTENT_SYNONYMS[s]
    return "unknown"


def _dedupe_strings_preserve_order(items: list[Any], *, max_items: int) -> list[str]:
    """Strip, drop empties, dedupe case-insensitively, cap length."""
    seen: set[str] = set()
    out: list[str] = []
    for x in items:
        s = str(x).strip()
        if not s:
            continue
        key = s.casefold()
        if key in seen:
            continue
        seen.add(key)
        out.append(s)
        if len(out) >= max_items:
            break
    return out


def _fallback_answer_from_results(
    row_count: int,
    sample: list[dict[str, Any]],
) -> str:
    """When the summarizer returns nothing useful, still give a short grounded reply."""
    if row_count == 0:
        return "No rows matched your question."
    if row_count == 1 and sample:
        row = sample[0]
        if len(row) <= 4:
            bits = [f"{k}: {v}" for k, v in list(row.items())[:6]]
            return "Result: " + "; ".join(bits) + "."
    return f"{row_count} row(s) returned. See the results table below for values."


def _build_vanna_question(state: AgentState) -> str:
    """
    Augment the user question with agent context so Vanna's retrieval + LLM
    align with intent, filters, and (on retry) the database validation error.
    """
    ctx = (state.get("conversation_context") or "").strip()
    parts: list[str] = []
    if ctx:
        parts.append("Earlier in this conversation:\n" + _truncate_detail(ctx, 2000))
    parts.append(state["question"].strip())
    base = "\n\n".join(parts)
    lines: list[str] = [base]
    intent = _normalize_intent(state.get("intent") or "")
    if intent and intent != "unknown":
        lines.append(f"Analysis: the question intent is '{intent}'.")
    filters = state.get("filters") or []
    if filters:
        lines.append("Apply these filters or time ranges if they match the schema: " + ", ".join(filters) + ".")
    tables = state.get("relevant_tables") or []
    if tables:
        lines.append("Prefer columns and joins that involve these tables: " + ", ".join(tables) + ".")
    schemas = get_settings().schema_introspection_list()
    if schemas:
        lines.append(
            "PostgreSQL: prefer schema-qualified names where helpful; introspected schema(s): "
            + ", ".join(schemas)
            + "."
        )
    lines.append(
        "Target dialect: PostgreSQL (use PostgreSQL date/time functions, casting, and ILIKE for case-insensitive text match when appropriate)."
    )
    err = state.get("sql_validation_error")
    if err:
        prev_sql = (state.get("sql") or "").strip()
        if prev_sql:
            lines.append(
                "The previous query that failed validation was:\n" + _truncate_detail(prev_sql, 1200)
            )
        if str(err).strip().lower().startswith("execution error:"):
            lines.append(
                "The previous SELECT passed EXPLAIN but failed at execution time. "
                "Return a corrected read-only SELECT or WITH query only. Error was: "
                + _truncate_detail(err, 600)
            )
        else:
            lines.append(
                "The previous SELECT failed Postgres validation (EXPLAIN). "
                "Return a corrected read-only SELECT or WITH query only. Error was: "
                + _truncate_detail(err, 600)
            )
    return "\n".join(lines)


def _embedding_query(state: AgentState) -> str:
    """Richer text for Vanna DDL embedding search than the raw question alone."""
    parts: list[str] = []
    ctx = (state.get("conversation_context") or "").strip()
    if ctx:
        parts.append(_truncate_detail(ctx, 300))
    parts.append(state["question"].strip())
    intent = _normalize_intent(state.get("intent") or "")
    if intent and intent != "unknown":
        parts.append(intent)
    for f in (state.get("filters") or [])[:6]:
        parts.append(str(f))
    return " ".join(p for p in parts if p)


def _schema_match_hints_for_embedding(question: str, schema: dict[str, Any]) -> str:
    """
    Append table/column identifiers that appear literally in the question so retrieval
    can align with the right DDL chunks (cheap lexical grounding on cached schema).
    """
    q = question.strip()
    if not q:
        return ""
    q_lower = q.lower()
    tables = schema.get("tables") or []
    hints: list[str] = []
    seen: set[str] = set()

    for t in tables:
        qn = str(t.get("qualifiedName") or "").strip()
        nm = str(t.get("name") or "").strip()
        if qn and qn.lower() in q_lower:
            key = qn.casefold()
            if key not in seen:
                seen.add(key)
                hints.append(qn.replace(".", " "))
            continue
        if nm and len(nm) >= 2 and re.search(rf"(?<![\w$]){re.escape(nm)}(?![\w$])", q, re.I):
            key = nm.casefold()
            if key not in seen:
                seen.add(key)
                hints.append((qn or nm).replace(".", " "))

    col_names: list[str] = []
    for t in tables:
        for col in (t.get("columns") or [])[:60]:
            cname = str(col.get("name") or "")
            if len(cname) < 4:
                continue
            ck = cname.casefold()
            if ck in seen:
                continue
            if re.search(rf"(?<![\w$]){re.escape(cname)}(?![\w$])", q, re.I):
                seen.add(ck)
                col_names.append(cname)
                if len(col_names) >= 6:
                    break
        if len(col_names) >= 6:
            break

    parts = hints[:8] + col_names[:6]
    return " ".join(parts)


async def understand_question(state: AgentState) -> dict[str, Any]:
    start = time.monotonic()
    steps: list[dict[str, Any]] = [
        {
            "step": "understand_question",
            "status": "running",
            "detail": "Classifying your question (intent and filters).\nWhy: This steers schema search and SQL style (counts vs trends vs lists).",
        },
    ]

    if not has_any_llm():
        steps.append(
            {
                "step": "understand_question",
                "status": "done",
                "detail": "No LLM API key configured; intent set to unknown.\nWhy: Intent needs an LLM call; without it, later steps use generic behavior.",
                "durationMs": int((time.monotonic() - start) * 1000),
            }
        )
        return {
            "intent": "unknown",
            "filters": [],
            "steps": steps,
            "duration_ms": {"understand_question": (time.monotonic() - start) * 1000},
        }

    system = (
        "Classify the user's data question. Reply with a single raw JSON object only — no markdown "
        "fences, no code blocks, no text before or after the object.\n"
        'Schema: {"intent": string, "filters": string[]}\n'
        "- intent: one of count | list | trend | comparison | diagram | unknown\n"
        "  - diagram: user wants a flowchart, ER/relationship diagram, schema map, or other visual graph "
        "(the chat UI renders Mermaid).\n"
        "- filters: up to 10 short phrases (dates, categories, regions, product names) extracted from "
        "the question; use [] if none.\n"
        'Examples:\n'
        '{"intent":"count","filters":["last quarter","region A"]}\n'
        '{"intent":"diagram","filters":["customers and orders"]}'
    )

    user_text = state["question"].strip()
    ctx = (state.get("conversation_context") or "").strip()
    if ctx:
        user_text = (
            "Prior chat context (disambiguate follow-ups; answer only the current question):\n"
            + _truncate_detail(ctx, 3500)
            + "\n\nCurrent question:\n"
            + state["question"].strip()
        )

    def _call() -> str:
        return chat_completion_text(
            system=system,
            user=user_text,
            max_tokens=200,
            temperature=0,
        )

    try:
        raw = await asyncio.to_thread(_call)
        if not raw.strip():
            raise ValueError("empty LLM response")
        parsed = _parse_llm_json(raw)
        intent = _normalize_intent(str(parsed.get("intent", "unknown")))
        raw_filters = parsed.get("filters") or []
        filters = (
            _dedupe_strings_preserve_order(list(raw_filters), max_items=10)
            if isinstance(raw_filters, list)
            else []
        )
        detail = (
            f"Intent: {intent}"
            + (f"; filters: {', '.join(filters)}" if filters else "")
            + "\nWhy: A short JSON classifier picks count | list | trend | comparison | diagram | unknown "
            "so retrieval and SQL prompts match what you asked for."
        )
        steps.append(
            {
                "step": "understand_question",
                "status": "done",
                "detail": detail,
                "durationMs": int((time.monotonic() - start) * 1000),
            }
        )
        return {
            "intent": intent,
            "filters": filters,
            "steps": steps,
            "duration_ms": {"understand_question": (time.monotonic() - start) * 1000},
        }
    except Exception as exc:  # noqa: BLE001
        logger.exception("understand_question failed: %s", exc)
        steps.append(
            {
                "step": "understand_question",
                "status": "done",
                "detail": "Intent could not be inferred; using unknown.\nWhy: The classifier failed or returned invalid JSON, so filters and intent are cleared.",
                "durationMs": int((time.monotonic() - start) * 1000),
            }
        )
        return {
            "intent": "unknown",
            "filters": [],
            "steps": steps,
            "duration_ms": {"understand_question": (time.monotonic() - start) * 1000},
        }


async def find_relevant_tables(state: AgentState) -> dict[str, Any]:
    start = time.monotonic()
    steps: list[dict[str, Any]] = [
        {
            "step": "find_relevant_tables",
            "status": "running",
            "detail": "Semantic search over trained DDL (embeddings).\nWhy: Surfaces likely tables before SQL generation so joins and columns stay on-schema.",
        },
    ]

    try:
        vn = get_vanna()
        settings = get_settings()
        max_tables = settings.vanna_relevant_tables_max
        schema = await get_schema()
        base_embed = _embedding_query(state)
        schema_hints = _schema_match_hints_for_embedding(state["question"], schema)
        rich_embed = f"{base_embed} {schema_hints}".strip() if schema_hints else base_embed
        raw_q = state["question"].strip()
        embed_queries = [rich_embed, raw_q] if rich_embed != raw_q else [rich_embed]

        def _related() -> list[str]:
            names: list[str] = []
            seen: set[str] = set()
            for q in embed_queries:
                for chunk in vn.get_related_ddl(q):
                    cleaned = relation_name_from_vanna_ddl_chunk(str(chunk))
                    if not cleaned:
                        continue
                    key = cleaned.casefold()
                    if key in seen:
                        continue
                    seen.add(key)
                    names.append(cleaned)
                    if len(names) >= max_tables:
                        return names
            return names

        table_names = await asyncio.to_thread(_related)
        dual = len(embed_queries) > 1
        hint_note = (
            f" Schema hints matched from your wording: {schema_hints}."
            if schema_hints
            else ""
        )
        if table_names:
            detail = (
                f"Tables to bias SQL: {', '.join(table_names)} (up to {max_tables})."
                f"{hint_note}\n"
                "Why: Vanna returns DDL chunks similar to the enriched query"
                + (" and to your raw question (second pass)." if dual else ".")
                + " Names are parsed from CREATE TABLE lines."
            )
        else:
            detail = (
                "No strong DDL matches for this question."
                f"{hint_note}\n"
                "Why: The vector index may be sparse or your wording may not overlap trained schema text; "
                "SQL generation still runs using the full prompt."
            )
        steps.append(
            {
                "step": "find_relevant_tables",
                "status": "done",
                "detail": detail,
                "durationMs": int((time.monotonic() - start) * 1000),
            }
        )
        return {
            "relevant_tables": table_names,
            "steps": steps,
            "duration_ms": {"find_relevant_tables": (time.monotonic() - start) * 1000},
        }
    except Exception as exc:  # noqa: BLE001
        logger.exception("find_relevant_tables failed: %s", exc)
        steps.append(
            {
                "step": "find_relevant_tables",
                "status": "done",
                "detail": "Table search skipped due to an error; continuing without a table shortlist.\nWhy: See server logs; SQL generation may still work from the full question.",
                "durationMs": int((time.monotonic() - start) * 1000),
            }
        )
        return {
            "relevant_tables": [],
            "steps": steps,
            "duration_ms": {"find_relevant_tables": (time.monotonic() - start) * 1000},
        }


async def generate_sql(state: AgentState) -> dict[str, Any]:
    start = time.monotonic()
    retry_n = int(state.get("sql_retry_count", 0))
    gen_detail = (
        f"Generating SQL (attempt {retry_n + 1}) via NL→SQL.\n"
        "Why: Vanna combines your question, intent, filters, and preferred tables with the trained schema."
        if retry_n > 0
        else "Generating SQL via NL→SQL.\nWhy: Vanna maps natural language to PostgreSQL using your trained DDL and examples."
    )
    steps: list[dict[str, Any]] = [
        {"step": "generate_sql", "status": "running", "detail": gen_detail},
    ]

    if state.get("error"):
        return {"steps": steps}

    try:
        vn = get_vanna()
        question_for_vanna = _build_vanna_question(state)

        def _gen() -> str:
            return vn.generate_sql(question_for_vanna)

        sql_raw = await asyncio.to_thread(_gen)
        sql = _normalize_generated_sql(sql_raw)
        if not sql:
            raise ValueError(f"Generated non-SELECT SQL: {sql_raw!r}")
        _reject_multi_statement_sql(sql)
        if not _is_read_only_select(sql):
            raise ValueError(f"Generated non-SELECT SQL: {sql}")

        steps.append(
            {
                "step": "generate_sql",
                "status": "done",
                "detail": "SQL generated (read-only SELECT or WITH).\nWhy: Only queries the configured data database; shown below for transparency.",
                "durationMs": int((time.monotonic() - start) * 1000),
                "sql": sql,
            }
        )
        return {
            "sql": sql,
            "error": None,
            "sql_validation_error": None,
            "steps": steps,
            "duration_ms": {"generate_sql": (time.monotonic() - start) * 1000},
        }
    except Exception as exc:  # noqa: BLE001
        logger.exception("generate_sql failed: %s", exc)
        user_msg, step_detail = _generate_sql_user_error(exc)
        new_retry = int(state.get("sql_retry_count", 0)) + 1
        steps.append(
            {
                "step": "generate_sql",
                "status": "error",
                "detail": step_detail,
                "durationMs": int((time.monotonic() - start) * 1000),
            }
        )
        return {
            "sql": "",
            "sql_valid": False,
            "sql_validation_error": _truncate_detail(step_detail, 800) or user_msg,
            "sql_retry_count": new_retry,
            "error": None,
            "steps": steps,
            "duration_ms": {"generate_sql": (time.monotonic() - start) * 1000},
        }


async def validate_sql(state: AgentState) -> dict[str, Any]:
    if state.get("error"):
        return {}

    sql_raw = state.get("sql") or ""
    sql = sql_raw.strip()

    # No SQL text — skip EXPLAIN; router will call generate_sql again when generation failed.
    if not sql:
        start = time.monotonic()
        gen_err = state.get("sql_validation_error")
        detail = (
            "Skipped EXPLAIN — no SQL text yet (generation reported an issue). The next step will retry SQL generation.\nWhy: Avoids noisy EXPLAIN on empty input."
            if gen_err
            else "No SQL text to validate.\nWhy: Retry will run SQL generation again."
        )
        return {
            "sql_valid": False,
            "sql_validation_error": gen_err or "No SQL to validate.",
            "steps": [
                {
                    "step": "validate_sql",
                    "status": "done" if gen_err else "error",
                    "detail": detail,
                    "durationMs": int((time.monotonic() - start) * 1000),
                },
            ],
            "duration_ms": {"validate_sql": (time.monotonic() - start) * 1000},
        }

    start = time.monotonic()
    steps: list[dict[str, Any]] = [
        {
            "step": "validate_sql",
            "status": "running",
            "detail": "Checking the query with Postgres EXPLAIN (no rows returned).\nWhy: Catches syntax and plan errors before execution.",
        },
    ]

    async with get_db_connection() as conn:
        try:
            await conn.execute(text(f"EXPLAIN {sql_raw}"))
            steps.append(
                {
                    "step": "validate_sql",
                    "status": "done",
                    "detail": "Postgres accepted EXPLAIN — query is syntactically valid and plannable.\nWhy: This does not prove results are correct, only that the engine can plan it.",
                    "durationMs": int((time.monotonic() - start) * 1000),
                }
            )
            return {
                "sql_valid": True,
                "sql_validation_error": None,
                "steps": steps,
                "duration_ms": {"validate_sql": (time.monotonic() - start) * 1000},
            }
        except Exception as exc:  # noqa: BLE001
            logger.exception("validate_sql failed: %s", exc)
            new_retry_count = int(state.get("sql_retry_count", 0)) + 1
            err_text = _truncate_detail(str(exc), 400)
            steps.append(
                {
                    "step": "validate_sql",
                    "status": "error",
                    "detail": f"SQL invalid (attempt {new_retry_count}): {err_text}",
                    "durationMs": int((time.monotonic() - start) * 1000),
                }
            )
            return {
                "sql_valid": False,
                "sql_retry_count": new_retry_count,
                "sql_validation_error": err_text,
                "steps": steps,
                "duration_ms": {"validate_sql": (time.monotonic() - start) * 1000},
            }


async def execute_sql(state: AgentState) -> dict[str, Any]:
    if state.get("error") or not state.get("sql_valid"):
        return {}

    start = time.monotonic()
    steps: list[dict[str, Any]] = [
        {
            "step": "execute_sql",
            "status": "running",
            "detail": "Executing SELECT against your data database (with a row cap).\nWhy: Returns the rows used for the answer and charts.",
        },
    ]

    sql = state.get("sql") or ""
    sql_exec = _sql_with_row_limit(sql)

    async with get_db_connection() as conn:
        try:
            result = await conn.execute(text(sql_exec))
            rows = result.mappings().all()
            if not rows:
                steps.append(
                    {
                        "step": "execute_sql",
                        "status": "done",
                        "detail": "Query returned 0 rows.\nWhy: Filters may exclude everything, or the data is empty for this slice.",
                        "durationMs": int((time.monotonic() - start) * 1000),
                    }
                )
                return {
                    "rows": [],
                    "columns": [],
                    "answer": "No results found for this query.",
                    "tables_used": list(state.get("relevant_tables", [])),
                    "steps": steps,
                    "duration_ms": {"execute_sql": (time.monotonic() - start) * 1000},
                }

            first_row = dict(rows[0])
            columns_out = infer_columns_from_row(first_row)
            rows_out = [dict(r) for r in rows]

            steps.append(
                {
                    "step": "execute_sql",
                    "status": "done",
                    "detail": f"Retrieved {len(rows_out)} row(s) (capped for safety).\nWhy: These rows feed the natural-language answer and visualization.",
                    "durationMs": int((time.monotonic() - start) * 1000),
                }
            )
            return {
                "rows": rows_out,
                "columns": columns_out,
                "tables_used": list(state.get("relevant_tables", [])),
                "steps": steps,
                "duration_ms": {"execute_sql": (time.monotonic() - start) * 1000},
            }
        except Exception as exc:  # noqa: BLE001
            logger.exception("execute_sql failed: %s", exc)
            new_retry = int(state.get("sql_retry_count", 0)) + 1
            err_text = _truncate_detail(str(exc), 400)
            steps.append(
                {
                    "step": "execute_sql",
                    "status": "error",
                    "detail": f"Query execution failed (attempt {new_retry}): {_truncate_detail(str(exc), 300)}",
                    "durationMs": int((time.monotonic() - start) * 1000),
                }
            )
            return {
                "sql_valid": False,
                "sql_retry_count": new_retry,
                "sql_validation_error": f"Execution error: {err_text}",
                "error": None,
                "steps": steps,
                "duration_ms": {"execute_sql": (time.monotonic() - start) * 1000},
            }


async def format_response(state: AgentState) -> dict[str, Any]:
    start = time.monotonic()
    steps: list[dict[str, Any]] = [
        {
            "step": "format_response",
            "status": "running",
            "detail": "Turning query results into a clear answer.\nWhy: Summarizes rows in your language; grounded on the result set, not the web.",
        },
    ]

    if state.get("error"):
        steps.append(
            {
                "step": "format_response",
                "status": "done",
                "detail": "Showing the error path.\nWhy: Earlier step failed; we surface that message instead of inventing numbers.",
                "durationMs": int((time.monotonic() - start) * 1000),
            }
        )
        return {
            "answer": state["error"],
            "steps": steps,
            "duration_ms": {"format_response": (time.monotonic() - start) * 1000},
        }

    if not state.get("sql_valid"):
        steps.append(
            {
                "step": "format_response",
                "status": "done",
                "detail": "Could not complete SQL after repeated attempts (validation, execution, or generation).\nWhy: The agent stopped at the configured LangGraph step limit or a terminal error; see the message below.",
                "durationMs": int((time.monotonic() - start) * 1000),
            }
        )
        hint = state.get("sql_validation_error")
        base = (
            "Could not produce a successful query after many attempts. "
            "Try rephrasing your question or naming specific tables or columns."
        )
        if hint:
            base += f" Last hint: {_truncate_detail(hint, 280)}"
        return {
            "answer": base,
            "steps": steps,
            "duration_ms": {"format_response": (time.monotonic() - start) * 1000},
        }

    row_count = len(state.get("rows", []))
    if row_count == 0:
        steps.append(
            {
                "step": "format_response",
                "status": "done",
                "detail": "No rows to summarize; passing through the empty-result message.\nWhy: The LLM step is skipped when there is nothing to describe.",
                "durationMs": int((time.monotonic() - start) * 1000),
            }
        )
        return {
            "answer": state.get("answer") or "No results found for this query.",
            "steps": steps,
            "duration_ms": {"format_response": (time.monotonic() - start) * 1000},
        }

    sample = state["rows"][:5]

    if not has_any_llm():
        fallback = _fallback_answer_from_results(row_count, sample)
        steps.append(
            {
                "step": "format_response",
                "status": "done",
                "detail": f"Summarizing without an LLM — template summary from the first rows ({row_count} rows).\nWhy: No API key; you still get a grounded line from the result set.",
                "durationMs": int((time.monotonic() - start) * 1000),
            }
        )
        return {
            "answer": fallback,
            "steps": steps,
            "duration_ms": {"format_response": (time.monotonic() - start) * 1000},
        }

    intent = _normalize_intent(state.get("intent") or "")
    intent_line = (
        f"Classified intent: {intent}.\n" if intent and intent != "unknown" else ""
    )
    system = FORMAT_RESPONSE_SYSTEM
    col_meta = state.get("columns") or []
    col_names = [str(c.get("name", "")).strip() for c in col_meta if isinstance(c, dict) and c.get("name")]
    columns_line = (
        f"\nResult columns (names): {', '.join(col_names)}\n" if col_names else ""
    )
    extra = format_response_extra_user_lines(
        question=state["question"],
        intent=intent,
    )
    user_content = (
        f"Question: {state['question']}\n"
        f"{intent_line}"
        f"{columns_line}"
        f"{extra}"
        f"\nResults ({row_count} rows total, showing first 5 rows):\n"
        f"{json.dumps(sample, indent=2, default=str)}"
    )

    def _call() -> str:
        # Slightly higher temperature than classification so prose reads natural while staying factual.
        return chat_completion_text(
            system=system, user=user_content, max_tokens=600, temperature=0.35
        )

    try:
        answer = await asyncio.to_thread(_call)
        answer = (answer or "").strip()
        if not answer:
            answer = _fallback_answer_from_results(row_count, sample)
        steps.append(
            {
                "step": "format_response",
                "status": "done",
                "detail": "Answer drafted from the result sample.\nWhy: The model only sees your question plus a small JSON sample of rows (privacy and token limits).",
                "durationMs": int((time.monotonic() - start) * 1000),
            }
        )
        return {
            "answer": answer,
            "steps": steps,
            "duration_ms": {"format_response": (time.monotonic() - start) * 1000},
        }
    except Exception as exc:  # noqa: BLE001
        logger.exception("format_response failed: %s", exc)
        steps.append(
            {
                "step": "format_response",
                "status": "done",
                "detail": "Formatting fell back to a simple summary.\nWhy: The summarizer raised an error; you still get a safe default line.",
                "durationMs": int((time.monotonic() - start) * 1000),
            }
        )
        mod = type(exc).__module__.lower()
        name = type(exc).__name__
        is_ai_upstream = (
            "anthropic" in mod
            or "openai" in mod
            or "APIError" in name
            or "RateLimitError" in name
            or "AuthenticationError" in name
        )
        answer = (
            "AI service temporarily unavailable. Please try again shortly."
            if is_ai_upstream
            else f"Found {row_count} results."
        )
        return {
            "answer": answer,
            "steps": steps,
            "duration_ms": {"format_response": (time.monotonic() - start) * 1000},
        }


async def generate_visualization(state: AgentState) -> dict[str, Any]:
    if state.get("error") or not state.get("rows"):
        steps = [
            {
                "step": "generate_visualization",
                "status": "done",
                "detail": "Chart: table only.\nWhy: No rows or an error path — nothing to plot.",
                "durationMs": 0,
            }
        ]
        return {"chart_type": "table", "chart_data": [], "steps": steps}

    start = time.monotonic()
    steps: list[dict[str, Any]] = [
        {
            "step": "generate_visualization",
            "status": "running",
            "detail": "Inferring chart type from column types and values.\nWhy: Picks bar/line/pie/table when the data supports it.",
        },
    ]

    rows = state["rows"]
    columns = state["columns"]
    chart_type, chart_data = infer_chart(rows, columns)

    steps.append(
        {
            "step": "generate_visualization",
            "status": "done",
            "detail": f"Using a {chart_type} visualization.\nWhy: Heuristic match from numeric/category columns in the result set.",
            "durationMs": int((time.monotonic() - start) * 1000),
        }
    )
    return {
        "chart_type": chart_type,
        "chart_data": chart_data,
        "steps": steps,
        "duration_ms": {"generate_visualization": (time.monotonic() - start) * 1000},
    }
