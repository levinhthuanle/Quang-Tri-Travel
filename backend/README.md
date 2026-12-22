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

New schema changes: edit `app/models/entities.py`, then `uv run alembic revision --autogenerate -m "..."`, review the
file, and `uv run python -m app.cli migrate`.

## Tests and lint

```bash
docker compose up -d postgres
uv run pytest            # uses database vqt_test (created automatically); each test runs in a rolled-back transaction
uv run ruff check . && uv run ruff format --check .
```

## Sessions and guest mode

- Cookie `vqt_session`: HS256 JWT `{userId, email, role, isGuest, iat, exp}` signed with `AUTH_SECRET`.
- The frontend proxy mints guest sessions (`guest_<uuid>`, 365 days); accounts get 7 days.
- `current_actor` reads the session (a guest with no row yet is virtual); `writing_actor` creates the guest row on the first
  write; `require_account(...)` rejects guests with `ACCOUNT_REQUIRED` (401) and wrong roles with `FORBIDDEN` (403).
- Register upgrades the guest row in place (same id); login merges guest favorites, reviews and tours into the account and
  deletes the guest row.
