# BACKEND SKILL — ChatSQL NL Database Agent
> Cursor: read this entire file before touching any backend code. It is the law.

---

## Stack & Versions

```
Python 3.11+
fastapi >= 0.115
uvicorn[standard] >= 0.30
langgraph >= 0.2
langchain-anthropic >= 0.3
langchain-community >= 0.3
vanna[postgres] >= 0.7
sqlalchemy[asyncio] >= 2.0
asyncpg >= 0.29
psycopg2-binary >= 2.9
alembic >= 1.13
langfuse >= 2.0
python-dotenv >= 1.0
pydantic >= 2.0
pydantic-settings >= 2.0
bcrypt >= 4.0
python-jose[cryptography] >= 3.3
python-multipart >= 0.0.9
mypy >= 1.10
ruff >= 0.4
pytest >= 8.0
pytest-asyncio >= 0.23
httpx >= 0.27
```

---

## Folder Structure

```
backend/
├── main.py                     ← FastAPI app factory
├── config.py                   ← Pydantic Settings (reads .env)
├── requirements.txt
├── .env.example
├── alembic.ini
├── alembic/
│   └── versions/               ← migration files
├── routers/
│   ├── __init__.py
│   ├── query.py                ← POST /query/stream (SSE)
│   ├── schema.py               ← GET /schema
│   ├── reports.py              ← CRUD /reports
│   └── auth.py                 ← POST /auth/login, /auth/me
├── agent/
│   ├── __init__.py
│   ├── state.py                ← AgentState TypedDict
│   ├── nodes.py                ← all 7 LangGraph nodes
│   ├── graph.py                ← compile and export the graph
│   └── tools.py                ← shared tools (execute_sql, get_schema_context)
├── db/
│   ├── __init__.py
│   ├── connection.py           ← async SQLAlchemy engine
│   ├── models.py               ← ORM models
│   └── introspect.py           ← schema introspection queries
├── services/
│   ├── __init__.py
│   ├── vanna_service.py        ← Vanna initialization and query
│   ├── report_service.py       ← report run + result storage
│   └── auth_service.py         ← password hashing, JWT
├── middleware/
│   ├── auth.py                 ← FastAPI dependency: get_current_user
│   └── rate_limit.py           ← per-user rate limiting
└── tests/
    ├── conftest.py
    ├── test_agent_nodes.py
    ├── test_schema_introspect.py
    └── test_reports.py
```

---

## Configuration (config.py)

```python
# backend/config.py
from pydantic_settings import BaseSettings
from functools import lru_cache

class Settings(BaseSettings):
    # Database
    database_url: str
    
    # Anthropic
    anthropic_api_key: str
    vanna_model: str = "claude-sonnet-4-6"
    
    # Auth
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 8  # 8 hours
    
    # Langfuse
    langfuse_public_key: str = ""
    langfuse_secret_key: str = ""
    langfuse_host: str = "http://localhost:3001"
    
    # App
    cors_origins: list[str] = ["http://localhost:3000"]
    environment: str = "development"
    
    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}

@lru_cache
def get_settings() -> Settings:
    return Settings()
```

---

## FastAPI App Factory (main.py)

```python
# backend/main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from config import get_settings
from db.connection import init_db
from routers import query, schema, reports, auth
import logging

logger = logging.getLogger(__name__)
settings = get_settings()

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    await init_db()
    logger.info("Database connection pool initialized")
    yield
    # Shutdown — cleanup if needed

app = FastAPI(
    title="ChatSQL API",
    version="1.0.0",
    docs_url="/docs" if settings.environment == "development" else None,
    redoc_url=None,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "PATCH"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/auth", tags=["auth"])
app.include_router(query.router, prefix="/query", tags=["query"])
app.include_router(schema.router, prefix="/schema", tags=["schema"])
app.include_router(reports.router, prefix="/reports", tags=["reports"])

@app.get("/health")
async def health():
    return {"status": "ok", "version": "1.0.0"}

# Global exception handler — never expose Python tracebacks to clients
from fastapi import Request
from fastapi.responses import JSONResponse

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception on {request.url}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"error": "Internal server error", "code": "INTERNAL_ERROR"},
    )
```

---

## Agent State (agent/state.py)

```python
# backend/agent/state.py
from typing import TypedDict, Literal, Any
from dataclasses import dataclass, field

class AgentState(TypedDict):
    # Input
    question: str
    user_id: str
    question_id: str
    
    # Intermediate
    intent: str                         # 'count' | 'list' | 'trend' | 'comparison' | 'unknown'
    relevant_tables: list[str]
    sql: str
    sql_valid: bool
    sql_retry_count: int
    
    # Output
    rows: list[dict[str, Any]]
    columns: list[dict[str, str]]       # [{name, type}]
    answer: str
    chart_type: Literal['bar', 'line', 'pie', 'table', 'number']
    chart_data: list[dict[str, Any]]
    tables_used: list[str]
    error: str | None
    
    # Metadata
    steps: list[dict[str, Any]]         # step log for streaming
    duration_ms: dict[str, float]       # per-node timing
```

---

## LangGraph Nodes (agent/nodes.py)

```python
# backend/agent/nodes.py
import time
import json
import logging
from anthropic import Anthropic
from langfuse import Langfuse
from .state import AgentState
from db.connection import get_db_connection
from services.vanna_service import get_vanna

logger = logging.getLogger(__name__)
anthropic = Anthropic()
langfuse = Langfuse()


def _emit_step(state: AgentState, step: str, status: str, detail: str, **extra) -> None:
    """Add a step entry to state for SSE streaming."""
    state["steps"].append({
        "step": step,
        "status": status,
        "detail": detail,
        **extra,
    })


async def understand_question(state: AgentState) -> AgentState:
    start = time.monotonic()
    _emit_step(state, "understand_question", "running", "Analyzing your question...")
    
    try:
        response = anthropic.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=200,
            system="Classify the user's database question. Return JSON only: {\"intent\": \"count|list|trend|comparison|unknown\", \"filters\": [\"any mentioned filters\"]}",
            messages=[{"role": "user", "content": state["question"]}],
        )
        parsed = json.loads(response.content[0].text)
        state["intent"] = parsed.get("intent", "unknown")
        state["duration_ms"]["understand_question"] = (time.monotonic() - start) * 1000
        _emit_step(state, "understand_question", "done", f"Intent: {state['intent']}")
    except Exception as e:
        logger.error(f"understand_question failed: {e}")
        state["intent"] = "unknown"
        _emit_step(state, "understand_question", "done", "Question analyzed")
    
    return state


async def find_relevant_tables(state: AgentState) -> AgentState:
    start = time.monotonic()
    _emit_step(state, "find_relevant_tables", "running", "Scanning database schema...")
    
    vanna = get_vanna()
    try:
        # Vanna returns the tables most relevant to the question using vector similarity
        tables = vanna.get_related_ddl(state["question"])
        table_names = [t.split("(")[0].replace("CREATE TABLE", "").strip() for t in tables]
        state["relevant_tables"] = table_names[:5]  # cap at 5 most relevant
        state["duration_ms"]["find_relevant_tables"] = (time.monotonic() - start) * 1000
        _emit_step(
            state, "find_relevant_tables", "done",
            f"Found {len(state['relevant_tables'])} relevant tables: {', '.join(state['relevant_tables'])}"
        )
    except Exception as e:
        logger.error(f"find_relevant_tables failed: {e}")
        state["relevant_tables"] = []
        _emit_step(state, "find_relevant_tables", "done", "Schema scanned")
    
    return state


async def generate_sql(state: AgentState) -> AgentState:
    start = time.monotonic()
    _emit_step(state, "generate_sql", "running", "Writing SQL query...")
    
    vanna = get_vanna()
    try:
        sql = vanna.generate_sql(state["question"])
        if not sql or not sql.strip().upper().startswith("SELECT"):
            raise ValueError(f"Generated non-SELECT SQL: {sql}")
        state["sql"] = sql
        state["duration_ms"]["generate_sql"] = (time.monotonic() - start) * 1000
        _emit_step(state, "generate_sql", "done", "SQL generated", sql=sql)
    except Exception as e:
        logger.error(f"generate_sql failed: {e}")
        state["error"] = "Could not generate a valid SQL query for this question."
        _emit_step(state, "generate_sql", "error", "Could not generate SQL")
    
    return state


async def validate_sql(state: AgentState) -> AgentState:
    if state.get("error"):
        return state
    
    start = time.monotonic()
    _emit_step(state, "validate_sql", "running", "Validating SQL syntax...")
    
    async with get_db_connection() as conn:
        try:
            # Use EXPLAIN to validate without executing
            await conn.execute(f"EXPLAIN {state['sql']}")
            state["sql_valid"] = True
            state["duration_ms"]["validate_sql"] = (time.monotonic() - start) * 1000
            _emit_step(state, "validate_sql", "done", "SQL is valid")
        except Exception as e:
            state["sql_valid"] = False
            state["sql_retry_count"] = state.get("sql_retry_count", 0) + 1
            _emit_step(state, "validate_sql", "error", f"SQL invalid, retrying... ({state['sql_retry_count']}/2)")
    
    return state


async def execute_sql(state: AgentState) -> AgentState:
    if state.get("error"):
        return state
    
    start = time.monotonic()
    _emit_step(state, "execute_sql", "running", "Running query against database...")
    
    async with get_db_connection() as conn:
        try:
            result = await conn.fetch(state["sql"])
            if not result:
                state["rows"] = []
                state["columns"] = []
                state["answer"] = "No results found for this query."
                _emit_step(state, "execute_sql", "done", "Query returned no results")
                return state
            
            state["rows"] = [dict(row) for row in result]
            state["columns"] = [
                {"name": k, "type": _infer_type(v)}
                for k, v in state["rows"][0].items()
            ]
            state["tables_used"] = state.get("relevant_tables", [])
            state["duration_ms"]["execute_sql"] = (time.monotonic() - start) * 1000
            _emit_step(state, "execute_sql", "done", f"Retrieved {len(state['rows'])} rows")
        except Exception as e:
            logger.error(f"execute_sql failed: {e}", exc_info=True)
            state["error"] = "Query execution failed. The database may have returned an error."
            _emit_step(state, "execute_sql", "error", "Query execution failed")
    
    return state


async def format_response(state: AgentState) -> AgentState:
    if state.get("error"):
        return state
    
    start = time.monotonic()
    _emit_step(state, "format_response", "running", "Writing answer...")
    
    # Build a brief summary for the LLM to humanize
    row_count = len(state["rows"])
    sample = state["rows"][:5]
    
    try:
        response = anthropic.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=300,
            system="Write a clear, concise 1-2 sentence answer to the user's question based on the query results. Include specific numbers. Do not mention SQL or databases.",
            messages=[{
                "role": "user",
                "content": f"Question: {state['question']}\n\nResults ({row_count} rows total, showing first 5):\n{json.dumps(sample, indent=2, default=str)}"
            }],
        )
        state["answer"] = response.content[0].text
        state["duration_ms"]["format_response"] = (time.monotonic() - start) * 1000
        _emit_step(state, "format_response", "done", "Answer ready")
    except Exception as e:
        logger.error(f"format_response failed: {e}")
        state["answer"] = f"Found {row_count} results."
        _emit_step(state, "format_response", "done", "Answer formatted")
    
    return state


async def generate_visualization(state: AgentState) -> AgentState:
    if state.get("error") or not state.get("rows"):
        state["chart_type"] = "table"
        state["chart_data"] = []
        return state
    
    start = time.monotonic()
    _emit_step(state, "generate_visualization", "running", "Choosing best visualization...")
    
    rows = state["rows"]
    columns = state["columns"]
    
    # Heuristic chart type selection
    num_cols = [c["name"] for c in columns if c["type"] == "number"]
    str_cols = [c["name"] for c in columns if c["type"] == "string"]
    date_cols = [c["name"] for c in columns if c["type"] == "date"]
    
    if len(rows) == 1 and len(num_cols) == 1:
        state["chart_type"] = "number"
        state["chart_data"] = [{"value": rows[0][num_cols[0]]}]
    elif date_cols and num_cols:
        state["chart_type"] = "line"
        state["chart_data"] = [{"label": str(r[date_cols[0]]), "value": r[num_cols[0]]} for r in rows]
    elif str_cols and num_cols and len(rows) <= 12:
        state["chart_type"] = "bar"
        state["chart_data"] = [{"label": str(r[str_cols[0]]), "value": r[num_cols[0]]} for r in rows]
    else:
        state["chart_type"] = "table"
        state["chart_data"] = []
    
    state["duration_ms"]["generate_visualization"] = (time.monotonic() - start) * 1000
    _emit_step(state, "generate_visualization", "done", f"Using {state['chart_type']} chart")
    return state


def _infer_type(value) -> str:
    """Infer a simplified column type from a Python value."""
    if isinstance(value, (int, float)):
        return "number"
    if hasattr(value, 'isoformat'):  # date/datetime
        return "date"
    if isinstance(value, bool):
        return "boolean"
    return "string"
```

---

## LangGraph Graph (agent/graph.py)

```python
# backend/agent/graph.py
from langgraph.graph import StateGraph, END
from .state import AgentState
from .nodes import (
    understand_question, find_relevant_tables, generate_sql,
    validate_sql, execute_sql, format_response, generate_visualization,
)

MAX_SQL_RETRIES = 2


def should_retry_sql(state: AgentState) -> str:
    """Route back to generate_sql if validation failed and retries remain."""
    if not state.get("sql_valid") and state.get("sql_retry_count", 0) < MAX_SQL_RETRIES:
        return "generate_sql"
    if state.get("error"):
        return "format_response"  # skip to error formatting
    return "execute_sql"


def build_graph() -> StateGraph:
    graph = StateGraph(AgentState)
    
    graph.add_node("understand_question", understand_question)
    graph.add_node("find_relevant_tables", find_relevant_tables)
    graph.add_node("generate_sql", generate_sql)
    graph.add_node("validate_sql", validate_sql)
    graph.add_node("execute_sql", execute_sql)
    graph.add_node("format_response", format_response)
    graph.add_node("generate_visualization", generate_visualization)
    
    graph.set_entry_point("understand_question")
    graph.add_edge("understand_question", "find_relevant_tables")
    graph.add_edge("find_relevant_tables", "generate_sql")
    graph.add_edge("generate_sql", "validate_sql")
    graph.add_conditional_edges("validate_sql", should_retry_sql, {
        "generate_sql": "generate_sql",
        "execute_sql": "execute_sql",
        "format_response": "format_response",
    })
    graph.add_edge("execute_sql", "format_response")
    graph.add_edge("format_response", "generate_visualization")
    graph.add_edge("generate_visualization", END)
    
    return graph.compile()


# Singleton — compiled once at import time
agent_graph = build_graph()
```

---

## SSE Streaming Endpoint (routers/query.py)

```python
# backend/routers/query.py
import uuid
import json
import time
import asyncio
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from middleware.auth import get_current_user
from middleware.rate_limit import rate_limit
from db.models import User
from agent.graph import agent_graph
from agent.state import AgentState
import logging

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/stream")
async def stream_query(
    q: str,
    current_user: User = Depends(get_current_user),
    _: None = Depends(rate_limit(max_calls=10, window_seconds=60)),
):
    if not q or len(q.strip()) < 3:
        raise HTTPException(status_code=400, detail={"error": "Question too short", "code": "INVALID_INPUT"})
    if len(q) > 1000:
        raise HTTPException(status_code=400, detail={"error": "Question too long", "code": "INVALID_INPUT"})

    initial_state: AgentState = {
        "question": q.strip(),
        "user_id": str(current_user.id),
        "question_id": str(uuid.uuid4()),
        "intent": "",
        "relevant_tables": [],
        "sql": "",
        "sql_valid": False,
        "sql_retry_count": 0,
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

    async def event_generator():
        last_step_count = 0
        
        # Run the graph with streaming
        async for state_delta in agent_graph.astream(initial_state):
            # Each delta is a dict of updated state keys from one node
            # Find any new steps and stream them
            current_state = state_delta.get(list(state_delta.keys())[-1], {})
            steps = current_state.get("steps", [])
            
            for step in steps[last_step_count:]:
                yield f"data: {json.dumps(step)}\n\n"
                await asyncio.sleep(0)  # yield to event loop for smooth streaming
            last_step_count = len(steps)
        
        # Stream the final result
        # Get the final state by running to completion (already done above via astream)
        # Re-invoke to get final state — alternatively track via state accumulation
        final_state = await agent_graph.ainvoke(initial_state)
        
        result = {
            "done": True,
            "result": {
                "questionId": final_state["question_id"],
                "question": final_state["question"],
                "answer": final_state.get("answer", final_state.get("error", "An error occurred.")),
                "sql": final_state.get("sql", ""),
                "rows": final_state.get("rows", []),
                "columns": final_state.get("columns", []),
                "chartType": final_state.get("chart_type", "table"),
                "chartData": final_state.get("chart_data", []),
                "tablesUsed": final_state.get("tables_used", []),
                "durationMs": sum(final_state.get("duration_ms", {}).values()),
            }
        }
        yield f"data: {json.dumps(result, default=str)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",  # Disable nginx buffering
        },
    )
```

---

## Auth Middleware (middleware/auth.py)

```python
# backend/middleware/auth.py
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt
from config import get_settings
from db.models import User
from db.connection import get_db_session

security = HTTPBearer()
settings = get_settings()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={"error": "Invalid or expired token", "code": "UNAUTHORIZED"},
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
        )
        user_id: str | None = payload.get("sub")
        if user_id is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    
    async with get_db_session() as session:
        user = await session.get(User, user_id)
        if user is None:
            raise credentials_exception
        return user
```

---

## Rate Limiting (middleware/rate_limit.py)

```python
# backend/middleware/rate_limit.py
import time
from collections import defaultdict
from fastapi import HTTPException, Request, Depends
from middleware.auth import get_current_user
from db.models import User

# In-memory store — replace with Redis for multi-process deployments
_call_counts: dict[str, list[float]] = defaultdict(list)


def rate_limit(max_calls: int, window_seconds: int):
    async def dependency(
        request: Request,
        current_user: User = Depends(get_current_user),
    ):
        key = f"user:{current_user.id}:{request.url.path}"
        now = time.time()
        window_start = now - window_seconds
        
        # Remove calls outside the window
        _call_counts[key] = [t for t in _call_counts[key] if t > window_start]
        
        if len(_call_counts[key]) >= max_calls:
            raise HTTPException(
                status_code=429,
                detail={"error": "Too many requests. Please wait before trying again.", "code": "RATE_LIMITED"},
            )
        
        _call_counts[key].append(now)
    
    return dependency
```

---

## Schema Introspection (db/introspect.py)

```python
# backend/db/introspect.py
from db.connection import get_db_connection
import functools
import time
import logging

logger = logging.getLogger(__name__)

# Cache for 5 minutes
_schema_cache: dict = {}
_schema_cached_at: float = 0
CACHE_TTL = 300  # seconds


async def get_schema() -> dict:
    global _schema_cache, _schema_cached_at
    
    now = time.time()
    if _schema_cache and (now - _schema_cached_at) < CACHE_TTL:
        return _schema_cache
    
    async with get_db_connection() as conn:
        # Get all tables and views
        tables_raw = await conn.fetch("""
            SELECT 
                t.table_name,
                COALESCE(s.n_live_tup, 0) as row_count
            FROM information_schema.tables t
            LEFT JOIN pg_stat_user_tables s ON s.relname = t.table_name
            WHERE t.table_schema = 'public'
              AND t.table_type IN ('BASE TABLE', 'VIEW')
            ORDER BY t.table_name
        """)
        
        # Get all columns
        columns_raw = await conn.fetch("""
            SELECT 
                c.table_name,
                c.column_name,
                c.data_type,
                c.is_nullable,
                c.column_default,
                CASE WHEN pk.column_name IS NOT NULL THEN true ELSE false END as is_primary_key
            FROM information_schema.columns c
            LEFT JOIN (
                SELECT kcu.table_name, kcu.column_name
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                    ON tc.constraint_name = kcu.constraint_name
                WHERE tc.constraint_type = 'PRIMARY KEY'
                  AND tc.table_schema = 'public'
            ) pk ON pk.table_name = c.table_name AND pk.column_name = c.column_name
            WHERE c.table_schema = 'public'
            ORDER BY c.table_name, c.ordinal_position
        """)
        
        # Get all foreign key relationships
        fks_raw = await conn.fetch("""
            SELECT
                kcu.table_name as source_table,
                kcu.column_name as source_column,
                ccu.table_name as target_table,
                ccu.column_name as target_column
            FROM information_schema.table_constraints tc
            JOIN information_schema.key_column_usage kcu
                ON tc.constraint_name = kcu.constraint_name
            JOIN information_schema.constraint_column_usage ccu
                ON ccu.constraint_name = tc.constraint_name
            WHERE tc.constraint_type = 'FOREIGN KEY'
              AND tc.table_schema = 'public'
        """)
    
    # Build FK lookup
    fk_map: dict[str, dict[str, dict]] = {}
    for fk in fks_raw:
        fk_map.setdefault(fk["source_table"], {})[fk["source_column"]] = {
            "referencesTable": fk["target_table"],
            "referencesColumn": fk["target_column"],
        }
    
    # Build column lookup
    col_map: dict[str, list] = {}
    for col in columns_raw:
        fk_info = fk_map.get(col["table_name"], {}).get(col["column_name"], {})
        col_map.setdefault(col["table_name"], []).append({
            "name": col["column_name"],
            "type": _simplify_pg_type(col["data_type"]),
            "nullable": col["is_nullable"] == "YES",
            "isPrimaryKey": col["is_primary_key"],
            "isForeignKey": bool(fk_info),
            **fk_info,
        })
    
    # Assemble tables
    tables = [
        {
            "name": t["table_name"],
            "rowCount": int(t["row_count"]),
            "columns": col_map.get(t["table_name"], []),
        }
        for t in tables_raw
    ]
    
    # Assemble relationships
    relationships = [
        {
            "id": f"{fk['source_table']}.{fk['source_column']}->{fk['target_table']}.{fk['target_column']}",
            "sourceTable": fk["source_table"],
            "sourceColumn": fk["source_column"],
            "targetTable": fk["target_table"],
            "targetColumn": fk["target_column"],
        }
        for fk in fks_raw
    ]
    
    _schema_cache = {"tables": tables, "relationships": relationships}
    _schema_cached_at = time.time()
    logger.info(f"Schema cached: {len(tables)} tables, {len(relationships)} relationships")
    return _schema_cache


def _simplify_pg_type(pg_type: str) -> str:
    """Map verbose PostgreSQL types to simple display types."""
    pg_type = pg_type.lower()
    if any(t in pg_type for t in ["int", "serial", "numeric", "decimal", "float", "double", "real"]):
        return "number"
    if any(t in pg_type for t in ["date", "time", "timestamp", "interval"]):
        return "date"
    if "bool" in pg_type:
        return "boolean"
    return "string"
```

---

## Vanna Service (services/vanna_service.py)

```python
# backend/services/vanna_service.py
# Vanna initialization — called once at startup
import logging
from functools import lru_cache
from config import get_settings
import vanna
from vanna.anthropic import AnthropicChat
from vanna.pgvector import PGVector

logger = logging.getLogger(__name__)
settings = get_settings()


class ChatSQLVanna(AnthropicChat, PGVector):
    """Vanna configured for Anthropic LLM + PGVector storage."""
    pass


@lru_cache(maxsize=1)
def get_vanna() -> ChatSQLVanna:
    vn = ChatSQLVanna(
        config={
            "api_key": settings.anthropic_api_key,
            "model": settings.vanna_model,
            "connection_string": settings.database_url,
        }
    )
    vn.connect_to_postgres(dsn=settings.database_url)
    logger.info("Vanna initialized and connected to PostgreSQL")
    return vn


async def train_vanna_on_schema():
    """
    Call this script once to train Vanna on your database schema.
    Run: python -c "import asyncio; from services.vanna_service import train_vanna_on_schema; asyncio.run(train_vanna_on_schema())"
    """
    vn = get_vanna()
    
    # 1. Train on DDL (table structure)
    from db.introspect import get_schema
    schema = await get_schema()
    for table in schema["tables"]:
        ddl_parts = [f"CREATE TABLE {table['name']} ("]
        col_parts = []
        for col in table["columns"]:
            pk = " PRIMARY KEY" if col["isPrimaryKey"] else ""
            fk = f" REFERENCES {col.get('referencesTable')}({col.get('referencesColumn')})" if col["isForeignKey"] else ""
            col_parts.append(f"  {col['name']} {col['type'].upper()}{pk}{fk}")
        ddl_parts.append(",\n".join(col_parts))
        ddl_parts.append(");")
        vn.train(ddl="\n".join(ddl_parts))
    
    # 2. Train on domain-specific Q&A pairs
    training_pairs = [
        # Add your actual domain training pairs here:
        ("how many teachers are registered", "SELECT COUNT(*) as total_teachers FROM teachers"),
        ("how many teachers completed level 0 training", "SELECT COUNT(*) FROM teachers t JOIN training_completions tc ON t.id = tc.teacher_id WHERE tc.level = 0"),
        ("show all training levels and how many teachers completed each", "SELECT tc.level, COUNT(DISTINCT tc.teacher_id) as teachers_completed FROM training_completions tc GROUP BY tc.level ORDER BY tc.level"),
        ("which teachers have not started any training", "SELECT t.name, t.email FROM teachers t WHERE t.id NOT IN (SELECT DISTINCT teacher_id FROM training_completions)"),
    ]
    
    for question, sql in training_pairs:
        vn.train(question=question, sql=sql)
    
    logger.info(f"Vanna trained on {len(schema['tables'])} tables and {len(training_pairs)} Q&A pairs")
```

---

## Database Models (db/models.py)

```python
# backend/db/models.py
from sqlalchemy import Column, String, DateTime, Text, Integer, Enum, ForeignKey, Boolean
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime
import uuid
import enum


class Base(DeclarativeBase):
    pass


class UserRole(str, enum.Enum):
    admin = "admin"
    viewer = "viewer"


class ReportSchedule(str, enum.Enum):
    manual = "manual"
    daily = "daily"
    weekly = "weekly"
    monthly = "monthly"


class User(Base):
    __tablename__ = "users"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    name = Column(String(255), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(Enum(UserRole), nullable=False, default=UserRole.viewer)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class QueryHistory(Base):
    __tablename__ = "query_history"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    question = Column(Text, nullable=False)
    sql = Column(Text)
    answer = Column(Text)
    feedback = Column(Integer)  # 1 = thumbs up, -1 = thumbs down, null = no feedback
    duration_ms = Column(Integer)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Report(Base):
    __tablename__ = "reports"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, default="")
    query_text = Column(Text, nullable=False)
    sql = Column(Text, nullable=False)
    schedule = Column(Enum(ReportSchedule), nullable=False, default=ReportSchedule.manual)
    last_run_at = Column(DateTime, nullable=True)
    is_deleted = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class ReportResult(Base):
    __tablename__ = "report_results"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    report_id = Column(UUID(as_uuid=True), ForeignKey("reports.id"), nullable=False, index=True)
    ran_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    row_count = Column(Integer, nullable=False)
    # Results stored as JSONB would be ideal; storing as Text here for simplicity
    rows_json = Column(Text, nullable=False)
    columns_json = Column(Text, nullable=False)
```

---

## No-Warning Checklist (run before every commit)

```bash
# Backend must pass ALL of these with zero output:
cd backend
mypy . --ignore-missing-imports
ruff check .
pytest tests/ -v

# If any fail, fix before committing.
```

---

## Security Non-Negotiables

1. **Read-only DB user** — the `DATABASE_URL` must connect as a PostgreSQL user with ONLY `SELECT` privileges. Never `INSERT`, `UPDATE`, `DELETE`, or `DROP`.
2. **No raw SQL interpolation** — Vanna handles parameterization. Never build SQL strings with f-strings from user input.
3. **JWT secrets in env** — never hardcode `jwt_secret` anywhere in code.
4. **Passwords as bcrypt** — use `bcrypt.hashpw()`, never store plaintext.
5. **All endpoints authenticated** — every router endpoint has `current_user: User = Depends(get_current_user)`. The only exceptions are `GET /health` and `POST /auth/login`.
6. **Tracebacks never reach the client** — the global exception handler in `main.py` catches all unhandled exceptions and returns a generic error JSON.
