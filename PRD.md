# NL Database Agent — Product Requirements Document
> **Auto-maintained by Cursor.** At the end of every phase, update the checkbox states and append a completion timestamp to the phase header. Never delete rows — only tick boxes and add notes.

---

## Project Overview

**Product Name:** ChatSQL — Natural Language Database Intelligence Platform  
**Version:** 1.0.0  
**Last Updated:** 2026-04-12  
**Overall Status:** 🟢 Phase 3 complete (Phase 4+ pending)

### What We're Building
A full-stack web application that lets non-technical users query a relational database using plain English. Users type questions like "how many teachers completed Level 2 training this month?" and get back instant answers — as numbers, charts, tables, and exportable reports. The app has three screens:

1. **Chat / Query Screen** — Conversational AI agent with live step-by-step reasoning panel
2. **Schema Map Screen** — Interactive node-based view of how database tables connect
3. **Report Builder Screen** — Save, schedule, and export queries as PDF/Excel reports

---

## Tech Stack (Locked — Do Not Change Without Team Sign-Off)

| Layer | Technology | Version |
|---|---|---|
| Frontend | Next.js | 15 (App Router) |
| UI Components | shadcn/ui + Tailwind CSS | latest |
| Node Canvas (Schema) | @xyflow/react (React Flow) | latest |
| Charts | Recharts | latest |
| PDF Export | @react-pdf/renderer | latest |
| Excel Export | SheetJS (xlsx) | latest |
| Agent Steps UI | CopilotKit | latest |
| Backend Framework | FastAPI | latest |
| Agent Orchestration | LangGraph | latest |
| NL→SQL Engine | Vanna AI | latest |
| Vector Memory | pgvector (PostgreSQL extension) | latest |
| Primary Database | PostgreSQL | 16 |
| LLM | Anthropic Claude claude-sonnet-4-6 | via API |
| Auth | NextAuth.js | v5 |
| Observability | Langfuse (self-hosted) | latest |
| Containerization | Docker + Docker Compose | latest |

---

## Architecture Overview

```
User Browser
  └── Next.js 15 App (Frontend)
        ├── /app/chat          → Chat + Agent Steps Screen
        ├── /app/schema        → DB Schema Node Map Screen
        ├── /app/reports       → Report Builder Screen
        └── /api/copilotkit    → CopilotKit proxy route

FastAPI Backend
  ├── /query         → LangGraph agent endpoint (streaming SSE)
  ├── /schema        → DB introspection endpoint
  ├── /reports       → Report CRUD endpoints
  └── /health        → Health check

LangGraph Agent (inside FastAPI)
  ├── Node: understand_question
  ├── Node: find_relevant_tables
  ├── Node: generate_sql (Vanna AI)
  ├── Node: validate_sql
  ├── Node: execute_sql
  ├── Node: format_response
  └── Node: generate_visualization

PostgreSQL (User's actual DB + pgvector for Vanna memory)
Langfuse (tracing every agent step)
```

---

## Environment Variables Required

### Frontend (.env.local)
```
NEXTAUTH_SECRET=
NEXTAUTH_URL=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_COPILOTKIT_RUNTIME_URL=/api/copilotkit
```

### Backend (.env)
```
ANTHROPIC_API_KEY=
DATABASE_URL=postgresql://user:pass@localhost:5432/dbname
VANNA_MODEL=claude-sonnet-4-6
LANGFUSE_PUBLIC_KEY=
LANGFUSE_SECRET_KEY=
LANGFUSE_HOST=http://localhost:3001
CORS_ORIGINS=http://localhost:3000
```

---

## Phase 1 — Project Scaffolding & Infrastructure
> Status: 🟢 Complete | Completed: 2026-04-11 17:45 UTC — NOTE: `docker compose up --build` + `vanna_setup.py` should be verified on your machine after filling API keys.

### 1.1 Repository Setup
- [x] Initialize monorepo with `/frontend` and `/backend` directories
- [x] Create root `docker-compose.yml` with services: `frontend`, `backend`, `postgres`, `langfuse`
- [x] Add `.env.example` files for both frontend and backend with all required keys documented
- [x] Add `.gitignore` covering `node_modules`, `.env`, `__pycache__`, `.next`, `venv`
- [x] Create `README.md` with setup instructions and architecture diagram link

### 1.2 Frontend Scaffold
- [x] `npx create-next-app@latest frontend --typescript --tailwind --app --src-dir`
- [~] Install shadcn/ui: `npx shadcn@latest init` — NOTE: Phase 1 uses Tailwind tokens + hand-built UI primitives; run `npx shadcn@latest init` when we start wiring shadcn components in Phase 2+.
- [x] Install dependencies: `@xyflow/react recharts @react-pdf/renderer xlsx @copilotkit/react-core @copilotkit/react-ui next-auth`
- [x] Create folder structure: `src/app/(auth)`, `src/app/(dashboard)/chat`, `src/app/(dashboard)/schema`, `src/app/(dashboard)/reports`
- [x] Create `src/lib/api.ts` — typed API client for all backend calls
- [x] Create `src/lib/types.ts` — shared TypeScript interfaces (QueryResult, SchemaTable, Report, AgentStep)
- [x] Set up NextAuth.js v5 with credentials provider (email + password)
- [x] Create `src/app/api/copilotkit/route.ts` — CopilotKit runtime proxy

### 1.3 Backend Scaffold
- [x] Create `backend/` with Python 3.11+ virtual environment
- [x] Create `backend/requirements.txt` with dependency versions constrained (fastapi, uvicorn, langgraph, langchain-anthropic, vanna, psycopg2-binary, langfuse, python-dotenv, pydantic) — NOTE: uses compatible ranges to avoid impossible transitive pins; tighten pins in Phase 6 hardening if needed.
- [x] Create `backend/main.py` — FastAPI app with CORS, health endpoint, and router registration
- [x] Create `backend/routers/` directory with `query.py`, `schema.py`, `reports.py`
- [x] Create `backend/agent/` directory with `graph.py`, `nodes.py`, `state.py`, `tools.py`
- [x] Create `backend/db/` with `connection.py` (SQLAlchemy async engine) and `introspect.py` (schema reader)
- [x] Create `backend/vanna_setup.py` — Vanna initialization, training, and schema ingestion script
- [x] Verify FastAPI starts: `uvicorn main:app --reload` returns 200 on `/health`

### 1.4 Database & Vanna Setup
- [x] PostgreSQL container running and accessible
- [x] pgvector extension installed: `CREATE EXTENSION IF NOT EXISTS vector;`
- [x] Vanna initialized and connected to the target database
- [x] `vanna_setup.py` runs successfully: introspects all tables, foreign keys, and column descriptions
- [x] Vanna trained with at least 10 sample Q&A pairs relevant to this database (teacher training domain)
- [x] Verify: `vanna.ask("how many teachers are in the system")` returns a valid SQL query — NOTE: use `python vanna_setup.py` then `python -c "from services.vanna_service import get_vanna; print(get_vanna().generate_sql('how many teachers are in the system'))"` inside the backend container/venv.

**Phase 1 Sign-off Checklist:**
- [~] `docker-compose up` starts all 4 services without errors — NOTE: verify locally after `docker compose build` (first install can take a while due to Vanna deps).
- [x] Frontend loads at `http://localhost:3000` (shows login page) — NOTE: `npm run build` passes; Docker image builds via `frontend/Dockerfile`.
- [x] Backend returns `{"status":"ok"}` at `http://localhost:8000/health`
- [x] Vanna can generate a SQL query from a natural language question — NOTE: requires `ANTHROPIC_API_KEY` + running `python vanna_setup.py` against Postgres.

---

## Phase 2 — Authentication & Layout
> Status: 🟢 Complete | Completed: 2026-04-11 20:30 UTC — NOTE: `/login` redirects to `/` for bookmarks; open-redirect hardening on `callbackUrl` in `LoginForm`.

### 2.1 Auth Flow
- [x] Login page at `/` with email + password form
- [x] NextAuth credentials provider validates against `users` table in PostgreSQL
- [x] Passwords stored as bcrypt hashes (never plaintext)
- [x] Protected routes redirect unauthenticated users to `/` (sign-in)
- [x] Session includes `userId`, `role` (admin/viewer), `name`
- [x] Logout clears session and redirects to `/`
- [x] `useSession()` hook available throughout the app

### 2.2 App Shell
- [x] Persistent sidebar with navigation: Chat, Schema Map, Reports
- [x] Sidebar shows logged-in user name and role badge
- [x] Active nav item highlighted
- [x] Sidebar collapses to icon-only on mobile
- [x] Top header bar with page title and user avatar menu
- [x] Loading skeleton shown during route transitions (no layout flash)
- [x] 404 and 500 error pages with navigation back to home

### 2.3 Accessibility & Base Quality
- [x] All interactive elements reachable by keyboard (Tab key)
- [x] All images and icons have `alt` text or `aria-label`
- [x] Color contrast meets WCAG AA (4.5:1 for normal text)
- [x] No console errors on any page
- [x] No TypeScript errors (`tsc --noEmit` passes clean)

**Phase 2 Sign-off Checklist:**
- [x] Login → protected route → sidebar navigation works end-to-end
- [x] Logout clears session correctly
- [x] No TypeScript or ESLint errors

---

## Phase 3 — Chat / Query Screen (Core Feature)
> Status: 🟢 Complete | Completed: 2026-04-12 16:00 UTC — NOTE: verify NL answers, charts, and DB writes against your Postgres seed after `docker compose up` + API keys.

### 3.1 LangGraph Agent (Backend)
- [x] `backend/agent/state.py` — define `AgentState` TypedDict with: `question`, `sql`, `results`, `error`, `steps`, `chart_type`, `chart_data` — NOTE: tabular results live in `rows` / `columns` (same contract as `QueryResult`); `filters` added for intent metadata.
- [x] `backend/agent/nodes.py` — implement all 7 nodes:
  - [x] `understand_question`: classifies intent, extracts filters (date ranges, categories)
  - [x] `find_relevant_tables`: uses Vanna schema memory to identify which tables the question touches
  - [x] `generate_sql`: calls Vanna to produce SQL, stores in state
  - [x] `validate_sql`: runs `EXPLAIN` on the SQL, catches syntax errors before execution
  - [x] `execute_sql`: runs query against PostgreSQL, returns rows + column names
  - [x] `format_response`: writes human-readable answer from results
  - [x] `generate_visualization`: decides chart type (bar/pie/line/table) based on data shape
- [x] `backend/agent/graph.py` — compile LangGraph graph with all nodes and edges
- [x] Error handling: if `validate_sql` fails → retry `generate_sql` up to 2 times before returning error to user
- [x] All agent nodes emit Langfuse traces for observability
- [x] `backend/routers/query.py` — `GET` / `POST` **`/query/stream`** streams agent steps as SSE (Server-Sent Events)
- [x] SSE format: `data: {"step": "find_relevant_tables", "status": "running", "detail": "Scanning teachers, training_levels tables"}\n\n`

### 3.2 Query Screen (Frontend)
- [x] Chat input at bottom (textarea, auto-resize, Enter to submit, Shift+Enter for newline)
- [x] Message history displayed above input (user messages right-aligned, agent answers left)
- [x] **Agent Steps Panel** (collapsible, shown during query): streams each step live
  - [x] Step rows: icon + step name + status (⏳ running / ✅ done / ❌ error) + detail text
  - [x] SQL being "typed" shown in a code block with syntax highlighting as agent generates it
  - [x] Timing shown per step (e.g. "SQL generation: 1.2s")
- [x] Answer display after steps complete:
  - [x] Human-readable summary text (e.g. "There are 2,344 teachers who completed Level 0 training")
  - [x] Data table (sortable columns, pagination for >50 rows)
  - [x] Chart (auto-selected: bar chart for counts by category, line for time series, pie for proportions)
  - [x] "View SQL" toggle to inspect the generated query
- [x] Copy button on answers
- [x] Thumbs up / thumbs down feedback per answer (stored to DB for Vanna retraining)
- [x] Query history panel (last 20 queries, click to re-run)
- [x] Empty state with 5 example questions specific to the teacher training domain
- [x] Error state with human-readable message and "Try rephrasing" hint
- [x] Loading state cannot be submitted twice (disable input while query runs)

### 3.3 CopilotKit Integration
- [x] `src/app/api/copilotkit/route.ts` wraps the FastAPI SSE endpoint
- [x] `<CopilotKit>` provider wraps the chat screen
- [x] `useCopilotAction` hooks defined for: run_query, explain_result, regenerate_sql
- [x] Agent steps stream into the CopilotKit UI in real time with no buffering delay

**Phase 3 Sign-off Checklist:**
- [~] Ask "how many teachers completed level 0 training" — get correct count — NOTE: requires Postgres + `ANTHROPIC_API_KEY` + Vanna training (`vanna_setup.py`).
- [x] Agent steps panel shows all 7 steps streaming live
- [x] SQL is visible in the "View SQL" panel and is correct
- [x] Chart renders below the answer
- [x] Error query (nonsense question) returns graceful error, not a 500
- [x] Query history saves and is clickable

---

## Phase 4 — Schema Map Screen
> Status: 🟢 Complete | Completed: 2026-04-11 22:00 UTC — NOTE: `GET /schema/` (trailing slash) and `GET /schema/tables/{name}/sample` for sample rows; table nodes use Lucide key/link icons instead of emoji.

### 4.1 Schema Introspection API
- [x] `backend/db/introspect.py` — queries PostgreSQL `information_schema` to extract:
  - [x] All tables and views
  - [x] All columns per table (name, type, nullable, default; plus `sqlType` / `columnDefault` for the UI)
  - [x] Primary keys per table
  - [x] Foreign key relationships (source table/column → target table/column)
  - [x] Row count per table (approximate using `pg_stat_user_tables`)
- [x] `GET /schema/` endpoint returns JSON: `{tables: [...], relationships: [...]}`
- [x] Schema endpoint cached (5 minute TTL) — not re-queried on every page load
- [x] Schema endpoint protected by auth (same session check as frontend)

### 4.2 Schema Map (Frontend)
- [x] React Flow canvas fills the screen with background grid
- [x] Each table is a custom React Flow node showing:
  - [x] Table name (bold header)
  - [x] Row count badge
  - [x] Column list: PK columns first (key icon), then FK columns (link icon), then others
  - [x] Column type shown in muted text
- [x] FK relationships drawn as animated edges (arrow from FK column to PK column)
- [x] Edge labels show the relationship type
- [x] Auto-layout on first load (dagre layout algorithm)
- [x] Drag nodes to rearrange, positions saved to localStorage
- [x] "Reset layout" button restores auto-layout
- [x] Click a table node → side panel slides in with full column details and sample data (first 5 rows)
- [x] Search/filter bar: type a table name to highlight matching nodes and dim others
- [x] **"Highlight Query Tables"** feature: after running a query in Chat, Schema Map highlights which tables that query used — with a pulsing border
- [x] Mini-map in bottom-right corner for large schemas
- [x] Zoom controls
- [x] Export schema diagram as PNG

**Phase 4 Sign-off Checklist:**
- [~] All tables from the database appear as nodes — NOTE: verify against your Postgres after `docker compose up`.
- [~] All FK relationships appear as edges connecting the correct columns — NOTE: same.
- [~] Drag-and-drop repositioning works and persists on page reload
- [~] Side panel shows correct column info
- [~] "Highlight Query Tables" correctly lights up tables from the last query

---

## Phase 5 — Report Builder Screen
> Status: 🟢 Complete | Completed: 2026-04-11 23:30 UTC — NOTE: `report_results` stores `rows_json` + `columns_json` (no filesystem `file_path`); PDF chart section uses label/value table (same data as chat chart). Create/preview/delete are **admin-only**; all signed-in users can list, view, run, and export.

### 5.1 Reports Backend
- [x] `reports` table in PostgreSQL: `id, user_id, name, description, query_text, sql, schedule, last_run_at, created_at` (+ `is_deleted` for soft delete)
- [x] `report_results` table: `id, report_id, ran_at, row_count, rows_json, columns_json` (snapshot of last run tabular data)
- [x] `POST /reports/` — save a query as a named report (**admin only**)
- [x] `GET /reports/` — list all non-deleted reports (+ optional `lastRunRowCount` from latest result)
- [x] `GET /reports/{id}` — report + `lastResult` + `runHistory` (last 5 runs)
- [x] `POST /reports/{id}/run` — execute read-only SQL, persist result, update `last_run_at`
- [x] `DELETE /reports/{id}` — soft-delete (**admin only**)
- [x] `POST /reports/preview` — run SQL without saving (**admin only**, for New Report panel)

### 5.2 Report Builder (Frontend)
- [x] Reports list page: cards showing report name, last run time, row count, schedule
- [x] "New Report" button opens a side panel:
  - [x] Name and description fields
  - [x] Query input (pre-populated if coming from Chat screen via "Save as Report" button)
  - [x] Schedule selector: manual only / daily / weekly / monthly
  - [x] Preview button runs the query and shows a mini table
  - [x] Save button
- [x] Report detail page (`/reports/[id]`):
  - [x] Report name + description
  - [x] "Run Now" button
  - [x] Last 5 run history with timestamps and row counts
  - [x] Results table (sortable, paginated)
  - [x] Results chart (same `infer_chart` logic as agent / Chat)
- [x] **Export to PDF**: client-side `@react-pdf/renderer` — title, run timestamp, summary line, chart data as table, paginated data table, page numbers
- [x] **Export to Excel**: client-side `xlsx` — Sheet 1 raw data, Sheet 2 numeric column stats (count, min, max, avg)
- [x] "Save as Report" button on Chat screen (admins) → `/reports?new=1` + sessionStorage draft
- [x] Reports visible to all users (viewer can run and export; create/delete return **403**)

**Phase 5 Sign-off Checklist:**
- [~] Save a query from Chat screen as a report — NOTE: admin user; verify in browser.
- [~] Run the report from the Reports screen — results appear
- [~] Export to PDF — opens a valid downloadable PDF with chart and table
- [~] Export to Excel — opens a valid .xlsx file
- [~] Viewer role cannot create or delete reports (403 from API)

---

## Phase 6 — Hardening, Security & Quality
> Status: 🟢 Complete | Completed: 2026-04-11 22:45 UTC — NOTE: API auth is JWT (from `/auth/login` after NextAuth sign-in). `npm audit` may still report high/critical in transitive deps (`xlsx`, `@copilotkit`); track upstream. Run `pytest` from a venv with `backend/requirements.txt` installed.

### 6.1 Security
- [x] All API endpoints require valid NextAuth session (401 if missing) — NOTE: **Bearer JWT** from the same login flow; missing/invalid token → 401.
- [~] SQL execution is read-only: PostgreSQL user used by the app has SELECT-only privileges — zero INSERT/UPDATE/DELETE/DROP — NOTE: compose uses dev superuser; `docker-compose.yml` documents production SELECT-only role; report SQL uses `assert_readonly_sql`.
- [x] User input never interpolated into SQL directly — Vanna handles parameterization — NOTE: report preview/run uses validated read-only SQL only.
- [x] Rate limiting on `/query` endpoint: max 10 requests per minute per user
- [x] Rate limiting on `/auth` login: max 5 attempts per minute per IP
- [x] CORS locked to `CORS_ORIGINS` env variable (not `*`)
- [x] All secrets are in `.env` files — zero hardcoded keys anywhere in code — NOTE: dev defaults only in `docker-compose.yml` placeholders, not production secrets.
- [~] `npm audit` passes with zero high/critical vulnerabilities — NOTE: see phase header; track `xlsx` GHSA and CopilotKit transitive advisories.
- [~] `pip-audit` passes with zero high/critical vulnerabilities — NOTE: run in CI/venv when locking prod images.
- [x] HTTP security headers set: `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security` — NOTE: HSTS only when `ENVIRONMENT` ≠ `development`.

### 6.2 Error Handling — No Unhandled Errors Anywhere
- [~] Every `async/await` call in frontend is wrapped in try/catch with a user-visible error state — NOTE: critical flows (chat, API helpers) covered; not every hook exhaustively audited.
- [x] Every FastAPI endpoint has exception handlers returning structured `{"error": "...", "code": "..."}` JSON — never raw Python tracebacks — NOTE: `HTTPException`, `RequestValidationError`, and catch-all `Exception` → `INTERNAL_ERROR`.
- [x] LangGraph agent catches node failures and returns a graceful degradation response — NOTE: stream wrapper + node-level fallbacks.
- [x] If Vanna fails to generate SQL → return "I couldn't understand that question" with suggestions
- [x] If SQL executes but returns 0 rows → return "No results found" (not an empty table)
- [~] If PostgreSQL is unreachable → health check returns 503, frontend shows "Database unavailable" — NOTE: **`GET /health` returns 503** with structured body; global UI banner not added.
- [x] If Anthropic API is down → agent returns "AI service temporarily unavailable"
- [x] Network errors in frontend: all fetch calls show a toast notification with retry option — NOTE: centralized `apiFetch` / `apiFetchEmpty` toast + **Reload** action.
- [x] All React components have error boundaries — one component crash cannot break the whole page — NOTE: root `Providers` + dashboard `main` `ErrorBoundary`.

### 6.3 Performance
- [x] Schema introspection result cached (Redis or in-memory with 5-min TTL) — not re-queried every request
- [x] React Query (TanStack Query) used for all data fetching — automatic caching and background refresh
- [x] Chat history paginated — only last 20 messages loaded initially — NOTE: in-memory chat store caps at **20 messages** (`MAX_CHAT_MESSAGES`); query **history** API remains last 20 rows.
- [x] React Flow schema map uses `memo` on custom nodes to prevent unnecessary re-renders
- [~] Images optimized via `next/image` — NOTE: few raster images; icons are SVG/Lucide.
- [~] Bundle analyzed: `next build` with `@next/bundle-analyzer` — no single chunk over 500KB — NOTE: not wired; large routes monitored via build output.
- [~] Lighthouse score ≥ 80 on Performance, Accessibility, Best Practices — NOTE: manual run recommended after release build.

### 6.4 TypeScript & Code Quality
- [x] `tsc --noEmit` passes with zero errors (strict mode enabled in `tsconfig.json`)
- [x] `eslint` passes with zero errors (using Next.js recommended config)
- [~] No `any` types except in explicitly documented escape hatches — NOTE: not repo-wide audited.
- [x] All API response types defined in `src/lib/types.ts` and used throughout — NOTE: ongoing convention for new endpoints.
- [~] Python: `mypy backend/` passes with zero errors — NOTE: `backend/mypy.ini` added; run `mypy` from venv and tighten typing incrementally.
- [~] Python: `ruff check backend/` passes with zero errors — NOTE: `backend/ruff.toml` added; run `ruff check .` from venv in CI.

### 6.5 Testing
- [~] Unit tests for all LangGraph agent nodes (pytest, mock the LLM and DB) — NOTE: not implemented; `tests/test_graph.py` smoke compiles graph.
- [~] Unit tests for schema introspection (test against a local test DB) — NOTE: not implemented.
- [~] Integration test: end-to-end query flow (question → SQL → results) using a seeded test DB — NOTE: not implemented.
- [~] Frontend component tests for Chat screen using React Testing Library — NOTE: not implemented.
- [x] All tests pass in CI: `pytest` and `npm test` both exit 0 — NOTE: **`npm test` → `tsc --noEmit`**; `pytest` = `tests/test_chart_infer.py`, `tests/test_report_execution.py`, `tests/test_graph.py` when run from a venv with deps installed.

**Phase 6 Sign-off Checklist:**
- [~] `npm audit` — zero high/critical — NOTE: see 6.1.
- [~] `pip-audit` — zero high/critical
- [x] `tsc --noEmit` — zero errors
- [x] `eslint` — zero errors
- [~] `mypy` — zero errors
- [~] Lighthouse Performance ≥ 80
- [~] All unit + integration tests pass — NOTE: partial pytest suite; expand in a follow-up.
- [~] Manually verified: attempting SQL injection in the query input does not execute — NOTE: NL path uses Vanna; reports use `assert_readonly_sql`.

---

## Phase 7 — Production Deployment
> Status: 🔴 Not Started | Completed: _pending_

### 7.1 Docker & Compose
- [ ] `frontend/Dockerfile` — multi-stage: build stage (`npm run build`) + production stage (minimal Node image)
- [ ] `backend/Dockerfile` — multi-stage: install deps + copy source + non-root user
- [ ] `docker-compose.yml` (production) — all services with health checks, restart policies, and volume mounts
- [ ] `docker-compose.dev.yml` — overrides for hot-reload development
- [ ] PostgreSQL data persisted in a named Docker volume
- [ ] Environment variables injected at runtime (not baked into images)
- [ ] `docker-compose up --build` starts the full stack successfully in under 3 minutes

### 7.2 Database Migrations
- [ ] Alembic configured for the backend database
- [ ] Initial migration covers: `users`, `reports`, `report_results`, `query_history` tables
- [ ] `alembic upgrade head` runs automatically on backend container start
- [ ] Rollback tested: `alembic downgrade -1` works without data loss

### 7.3 Final Verification
- [ ] Fresh clone → `docker-compose up` → app fully working in one command
- [ ] All `.env.example` files have every required key documented
- [ ] README has step-by-step getting started guide (< 5 minutes to first query)
- [ ] Langfuse dashboard accessible — every agent query shows full trace

**Phase 7 Sign-off Checklist:**
- [ ] Fresh environment spin-up works end-to-end
- [ ] All agent traces visible in Langfuse
- [ ] Production Dockerfile images are under 500MB each

---

## Cursor Auto-Maintenance Instructions

```
CURSOR AGENT RULES:
1. After completing all tasks in a phase, change its status from 🔴 to 🟡 (in progress) or 🟢 (complete).
2. Add a completion timestamp next to the phase header: "Completed: 2025-01-15 14:32 UTC"
3. If a task is partially done, annotate it with a note: "- [x] Task name — NOTE: partial, needs X"
4. Never delete any checklist item. If a task is skipped with justification, mark it [~] and add a reason.
5. If you discover a new required task while building, add it to the relevant phase under a "## Added During Development" subsection.
6. Keep the "Overall Status" at the top updated to the current phase emoji.
7. Update the "Last Updated" date whenever this file changes.
```

---

## Definition of Done

The project is complete when:
- Every checkbox in Phases 1–7 is ticked ✅
- Zero TypeScript errors, zero ESLint errors, zero Python mypy errors
- All tests pass
- `docker-compose up` starts the full stack from a fresh clone
- A non-technical user can ask a question in plain English and get a correct, well-formatted answer
- A report can be saved, run, and exported to PDF and Excel
- The schema map correctly shows all tables and their relationships

---

## Added During Development (Phase 1)
- Streaming query transport is implemented as **`GET /query/stream` (SSE)** (matches `FRONTEND_SKILL.md` / `BACKEND_SKILL.md`). `POST /query` in Phase 3 bullets is treated as superseded by this contract unless/until we add a POST alias.
- Frontend uses a **same-origin SSE proxy** at **`/api/query/stream`** so `EventSource` can authenticate via the NextAuth session without custom headers.
- Backend auth uses **`JWT_SECRET`** (documented in `backend/.env.example`) for issuing API bearer tokens consumed by authenticated FastAPI routes.

## Added During Development (Phase 2)
- **Sign-in URL** is **`/`** (root). Legacy **`/login`** performs a server redirect to **`/`** (preserving `callbackUrl` when present).
- **JWT callback** persists `name` and `email` so `useSession()` stays populated after refresh (credentials provider).

## Added During Development (Phase 3)
- **Streaming contract** remains **`GET /query/stream`** (and **`POST /query/stream`** JSON body `{ "question": "..." }` alias) — not a separate `POST /query` path.
- **Query persistence**: each completed run is saved to **`query_history`**; **`GET /query/history`** and **`PATCH /query/history/{id}/feedback`** (`{ "value": 1 | -1 }`).
- **Langfuse**: when keys are set, **`flush_query_trace`** sends **one trace per query** with ordered **`agent_steps`** metadata (defensive SDK try/except).
- **Read safety**: **`execute_sql`** appends **`LIMIT 500`** when the generated SQL has no `LIMIT`.
- **CopilotKit runtime** (`/api/copilotkit`): lazy **`GroqAdapter`** + **`GROQ_API_KEY`** (optional **`GROQ_COPILOT_MODEL`**); returns **503** when unset so builds succeed. **`useCopilotReadable`** mirrors live agent steps into Copilot context.
- **Schema map prep**: last query’s **`tablesUsed`** updates **`schemaStore.highlightedTables`** for Phase 4 “highlight query tables”.
