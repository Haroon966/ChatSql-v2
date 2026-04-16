# ChatSQL

Natural language → SQL intelligence platform described in `PRD.md`.

## Architecture

```mermaid
flowchart LR
  Browser[User Browser] --> Next[Next.js 15 App]
  Next -->|JWT via NextAuth| FastAPI[FastAPI Backend]
  Next -->|SSE /api/query/stream proxy| FastAPI
  FastAPI --> Postgres[(PostgreSQL + pgvector)]
  FastAPI --> Vanna[Vanna AI]
  Vanna --> Postgres
  Next --> LangfuseUI[Langfuse UI :3001]
  LangfuseUI --> Postgres
```

## Prerequisites

- Docker + Docker Compose
- Node 20+ (for local frontend dev outside Docker)
- Python 3.12+ (for local backend dev outside Docker)

> Note: the first `pip install -r backend/requirements.txt` can take several minutes because Vanna pulls embedding / vector-store dependencies.

## Quick start (Docker Compose)

1. Copy env files:

```bash
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

2. Fill in at least:

- `ANTHROPIC_API_KEY` (backend `.env`)
- `JWT_SECRET` (backend) and **`AUTH_SECRET`** or `NEXTAUTH_SECRET` in **`frontend/.env.local`** (long random strings; Auth.js v5 prefers `AUTH_SECRET`)
- Optional: `GROQ_API_KEY` in **`frontend/.env.local`** if you want the CopilotKit runtime (`/api/copilotkit`) to connect; the main chat uses the FastAPI SSE proxy without it. Override the Groq model with `GROQ_COPILOT_MODEL` if needed.

3. Start the stack:

```bash
docker compose up --build
```

For **API hot reload** with a bind-mounted backend, use
`docker compose -f docker-compose.yml -f docker-compose.dev.yml up` (see [docker-compose.dev.yml](docker-compose.dev.yml)).
For **`ENVIRONMENT=production`** on the API container, add
`-f docker-compose.prod.yml` (see [docker-compose.prod.yml](docker-compose.prod.yml)).

The frontend container sets **`INTERNAL_API_URL=http://backend:8000`** so NextAuth and API route proxies can reach FastAPI. Your browser still uses **`NEXT_PUBLIC_API_URL`** (`http://localhost:8000`).

4. Train Vanna (after Postgres is healthy and tables exist):

```bash
docker compose exec backend python vanna_setup.py
```

5. Open the app:

- Frontend: `http://localhost:3000` (sign-in at `/`, then Chat at `/chat`)
- Backend health: `http://localhost:8000/health`
- Langfuse UI: `http://localhost:3001`

### Default credentials (dev seed)

After the backend runs migrations/seed on startup:

- Email: `admin@chatsql.local`
- Password: `password`

## Local development (without Docker UI containers)

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

## Project structure

- `frontend/` — Next.js 15 (App Router) + Tailwind + NextAuth + TanStack Query + Zustand (see `FRONTEND_SKILL.md`)
- `backend/` — FastAPI + LangGraph + Vanna + SQLAlchemy async (see `BACKEND_SKILL.md`)
- `docker/` — Postgres init scripts (extensions, sample schema, Langfuse DB)

## Conventions

- Product requirements and phase tracking live in `PRD.md` (auto-maintained checklists).
- Frontend/back-end “laws” live in `FRONTEND_SKILL.md` and `BACKEND_SKILL.md`.
# ChatSql-v2
