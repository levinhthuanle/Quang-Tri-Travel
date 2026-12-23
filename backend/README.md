# Backend — Về Quảng Trị API (FastAPI)

Python 3.12 · FastAPI · Pydantic v2 · SQLAlchemy 2 (psycopg 3) · Alembic · pytest · [uv](https://docs.astral.sh/uv/).
Contract: `../specs/008-fastapi-backend/contracts/api.md`. Code conventions: `CONVENTIONS.md`.

## Run locally

```bash
docker compose up -d postgres            # from the repo root
cp .env.example .env                     # AUTH_SECRET must equal frontend/.env
uv sync
uv run python -m app.cli migrate         # alembic upgrade head (adopts a Prisma-migrated database, see below)
uv run python -m app.cli seed            # demo data (local databases only)
uv run uvicorn app.main:app --reload --port 8000    # docs: http://localhost:8000/docs
```

## CLI (`uv run python -m app.cli <command>`)

| Command | What it does |
| --- | --- |
| `migrate` | `alembic upgrade head`. A database created by the old Prisma app is first stamped at `0001_baseline` — only if every Prisma migration the baseline replays finished; otherwise it stops. |
| `seed` | Wipes and loads demo data. Refuses `APP_ENV=production` (unless `ALLOW_DEMO_SEED=true`) and non-local hosts (unless `ALLOW_REMOTE_SEED=true`). |
| `preflight` | Readiness checks: env, database, migrations, seed counts, music files. Exit code 1 on failure. |
| `prune-guests --days N` | Deletes guest rows older than N days (default 30) that saved nothing. Run periodically. |
| `index-knowledge` | Rebuilds the trip-assistant search index (Weaviate collection `KnowledgeChunk`) from the catalog in Postgres: chunks + e5-small vectors. Idempotent (drops and recreates). Run after catalog changes. |
| `prune-assistant --days N` | Deletes assistant conversations idle for N days (default `ASSISTANT_RETENTION_DAYS`, 30). Also runs opportunistically once an hour. |

New schema changes: edit `app/models/entities.py`, then `uv run alembic revision --autogenerate -m "..."`, review the
file, and `uv run python -m app.cli migrate`.

## Tests and lint

```bash
docker compose up -d postgres
uv run pytest            # uses database vqt_test (created automatically); each test runs in a rolled-back transaction
uv run ruff check . && uv run ruff format --check .
```

## Trip assistant (feature 007)

`app/modules/assistant/`: RAG chatbot. `POST /api/assistant/chat` streams SSE (`conversation`, `status`, `text`,
`sources`, `itinerary`, `done`, `error`); a manual tool loop over `search_catalog` (Weaviate hybrid: BM25 on
accent-folded text + e5-small vectors), `get_place`, `list_areas` and `plan_trip` (recommendations engine, 1-3 days,
must-visit places; the result is stored as a draft and saved with `POST /api/assistant/drafts/{id}/save`).

```bash
docker compose up -d weaviate                        # from the repo root (ports 8080 / 50051)
uv sync --extra aicore                               # only for ASSISTANT_PROVIDER=sap_aicore
uv run python -m app.cli index-knowledge             # first run downloads e5-small (~120 MB) into .embedding-cache
```

Provider: `ASSISTANT_PROVIDER=anthropic` + `ANTHROPIC_API_KEY` (production, default model `claude-opus-5-6`, effort
`medium`, server-side refusal fallbacks) or `sap_aicore` + `AICORE_SERVICE_KEY` (local testing). Tests use a fake
provider and retriever (no network). Kill switch: `ASSISTANT_ENABLED=false`.

## Sessions and guest mode

- Cookie `vqt_session`: HS256 JWT `{userId, email, role, isGuest, iat, exp}` signed with `AUTH_SECRET`.
- The frontend proxy mints guest sessions (`guest_<uuid>`, 365 days); accounts get 7 days.
- `current_actor` reads the session (a guest with no row yet is virtual); `writing_actor` creates the guest row on the first
  write; `require_account(...)` rejects guests with `ACCOUNT_REQUIRED` (401) and wrong roles with `FORBIDDEN` (403).
- Register upgrades the guest row in place (same id); login merges guest favorites, reviews and tours into the account and
  deletes the guest row.
