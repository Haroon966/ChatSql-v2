# Orchestra Agent Team + TBProd knowledge pack

Multi-LLM orchestration (**MCP + CLI**) for warehouse analysis on top of the TBProd database knowledge pack. No web UI.

## What it does

1. **Reasoning → Planning → Plan Execution → SQL Writer → SQL Executor → Report**
2. Uses [`knowledge/`](knowledge/) for schema, domains, and inferred joins
3. Runs **read-only** SQL on BigQuery (preferred when configured), else Postgres (`DATA_DATABASE_URL`), else [`db/sample.db`](db/sample.db)
4. Exports **PDF / DOCX / XLSX / charts / interactive HTML dashboard / video** automatically (no custom export code)
5. Publishes a convenience package to root [`deliverables/`](deliverables/) (latest files flat + `history/`)
6. Optional **[OpenMontage](https://github.com/calesthio/OpenMontage)** install for full agentic video production

## Quick start

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -e .
cp .env.example .env   # set BIGQUERY_* or DATA_DATABASE_URL + at least one LLM API key

python scripts/install_skills.py

orchestra models
orchestra run "How many valid FDE schools are there?" --export pdf,xlsx,chart,dashboard
orchestra mcp          # stdio MCP for Cursor / Claude / Codex
```

**Analysis / reports:** `orchestra_run` / `orchestra run "…"` with `pdf`, `docx`, `xlsx`, `chart`, `dashboard`.

**Video / image:** do **not** use `orchestra_run` for video. Use skill `openmontage-video` — Cursor Claude agent runs SQL via `execute_sql_tool`, then `make_video_tool` (see `.cursor/rules/video-image-claude.mdc`). Full cinematic pipelines: `python scripts/install_openmontage.py` then `openmontage/AGENT_GUIDE.md`.

Interactive dashboards: `--export dashboard` (or `html`) writes `dashboard.html` with Plotly charts.

**Find your files:** open [`deliverables/START_HERE.html`](deliverables/START_HERE.html). Latest exports sit flat in `deliverables/`; older runs are under `deliverables/history/`.

### Cursor MCP snippet

Add to MCP settings (example):

```json
{
  "mcpServers": {
    "orchestra": {
      "command": "orchestra",
      "args": ["mcp"],
      "cwd": "/absolute/path/to/chatsql"
    }
  }
}
```

Then ask: `@Orchestra Analyze teacher training completion and export a PDF`.

## Layout

```text
AGENTS.md / CLAUDE.md / PRD.md
orchestra/           # MCP + CLI + agents + tools
knowledge/           # generated DB knowledge pack
db/                  # schemas, samples, SQLite sandbox
.cursor/skills/      # domain + orchestra skills
scripts/build_knowledge.py
scripts/install_skills.py
scripts/install_openmontage.py
openmontage/         # local OpenMontage clone (gitignored)
```

## Environment

See [`.env.example`](.env.example):

| Variable | Purpose |
|----------|---------|
| `ORCHESTRA_DATA_BACKEND` | `auto` (default), `bigquery`, `postgres`, or `sqlite` |
| `BIGQUERY_PROJECT` / `BIGQUERY_DATASET` | Live BigQuery warehouse (set explicitly; no hard-coded default) |
| `BIGQUERY_CREDENTIALS_FILE` / `GOOGLE_APPLICATION_CREDENTIALS` | SA JSON; else ADC |
| `DATA_DATABASE_URL` | Live Postgres (used when BQ unavailable or backend forced) |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `XAI_API_KEY` | LLM providers |
| `ORCHESTRA_*_MODEL` | Per-agent `provider:model` |
| `ORCHESTRA_FALLBACK_MODELS` | JSON list of fallback models |
| `ORCHESTRA_DELIVERABLES_DIR` | User-facing exports folder (default `deliverables/`) |
| `ORCHESTRA_ROW_LIMIT` | Max rows (default 500) |
| `OPENMONTAGE_ROOT` | Path to OpenMontage install (default `openmontage`) |

## Knowledge pack

Regenerate after refreshing `db/`:

```bash
python3 scripts/build_knowledge.py
```

Domain routing and join rules: [AGENTS.md](AGENTS.md).

## Skills

Canonical skills live in `.cursor/skills/` (Orchestra domains, OpenMontage video, [GSAP](https://github.com/greensock/gsap-skills)). Install to Claude/Codex/etc.:

```bash
python scripts/install_skills.py
# or refresh GSAP only:
# npx skills add https://github.com/greensock/gsap-skills
```
# Chatsql-MCP
