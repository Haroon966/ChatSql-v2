"""Unit tests for LangGraph routing helpers (no LLM / DB)."""

from agent.graph import after_execute_sql, should_retry_sql


def _base_state():
    return {
        "question": "q",
        "conversation_context": "",
        "user_id": "u",
        "question_id": "id",
        "intent": "",
        "filters": [],
        "relevant_tables": [],
        "sql": "",
        "sql_valid": False,
        "sql_retry_count": 0,
        "sql_validation_error": None,
        "rows": [],
        "columns": [],
        "answer": "",
        "chart_type": "table",
        "chart_data": [],
        "tables_used": [],
        "error": None,
        "steps": [],
        "duration_ms": {},
    }


def test_should_retry_sql_upstream_error_goes_to_format():
    s = _base_state()
    s["error"] = "upstream failed"
    assert should_retry_sql(s) == "format_response"


def test_should_retry_sql_valid_goes_to_execute():
    s = _base_state()
    s["sql_valid"] = True
    assert should_retry_sql(s) == "execute_sql"


def test_should_retry_sql_invalid_unlimited_loop_to_generate():
    s = _base_state()
    s["sql_valid"] = False
    s["sql_retry_count"] = 99
    assert should_retry_sql(s) == "generate_sql"


def test_after_execute_error_upstream_goes_to_format():
    s = _base_state()
    s["error"] = "bad"
    assert after_execute_sql(s) == "format_response"


def test_after_execute_success_goes_to_format():
    s = _base_state()
    s["sql_valid"] = True
    assert after_execute_sql(s) == "format_response"


def test_after_execute_failure_retries_generate():
    s = _base_state()
    s["sql_valid"] = False
    s["error"] = None
    assert after_execute_sql(s) == "generate_sql"
