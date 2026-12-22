# Backend conventions (feature 008)

Read with: `specs/008-fastapi-backend/contracts/api.md` (endpoints + shapes) and `.specify/memory/constitution.md`.

## Behaviour reference
The TypeScript implementation at commit **33cca9a** is the source of truth for behaviour and JSON shapes.
Paths at that commit are **without** the `frontend/` prefix, e.g. `git show 33cca9a:src/modules/catalog/restaurant-service.ts`.
Port the logic faithfully (filters, ordering, defaults, validation limits, error cases). When the TS used a zod schema,
mirror every constraint in Pydantic (min/max, trim, lowercasing, empty-string-as-undefined, defaults).

## Module layout
```
app/modules/<domain>/
  __init__.py   public API: `router` + functions other modules may call (import ONLY these from other modules)
  router.py     FastAPI APIRouter (no prefix; paths start with the resource, e.g. "/restaurants"); tags=["<domain>"]
  service.py    business logic + SQLAlchemy queries (plain functions taking `db: Session`)
  schemas.py    Pydantic request models (subclass app.core.schema.ApiModel → camelCase JSON)
```
Routers are auto-discovered (app/main.py): exporting `router` from `__init__.py` is enough. Do not edit app/main.py or app/core/*.
If you believe core needs a change, describe it in your report instead.

## Building blocks (app/core)
- `get_db` (db.py) → `Session`. Services that write call `db.commit()`.
- `ApiModel` (schema.py) for requests. Responses: return dicts with camelCase keys exactly like the TS, via `ok(data, status)` (responses.py).
- `AppError(code, message, status, fields=None)` (errors.py) for every business error. Codes per the contract.
- `serialize.plain(dict)` turns enums → strings and datetimes → ISO UTC ("...Z"). Build response dicts explicitly (camelCase keys) and pass them through `plain`.
- Session dependencies (session.py): `current_session` (optional), `current_actor` (virtual guest allowed, never writes),
  `writing_actor` (creates the guest row; use on every write endpoint), `require_account("ADMIN", ...)`. `Actor.exists` is False for a guest without a row.
- Cache (cache.py): `cached(CATALOG_CACHE | AREAS_CACHE, ttl, loader)`; writers call `invalidate(...)`.
- Models: `from app.models import Restaurant, ...` (snake_case attributes; DB columns keep camelCase names).
- Ids for new rows: default `new_id()` (cuid2) is applied automatically.

## Tests
- `tests/test_<domain>.py`: port the TS unit tests of your modules (`git show 33cca9a:src/...test.ts`) and add API tests for
  every endpoint you own (happy path + main error codes + auth/guest behaviour).
- Fixtures in tests/conftest.py: `db`, `client`, `guest_client` (fresh guest, no row), `login_as(user)`. Factories in tests/factories.py.
  Need more factories? Put them in your own test file.
- Run: `uv run pytest tests/test_<domain>.py` and `uv run ruff check app tests && uv run ruff format app tests`.
- Requires local Postgres (`docker compose up -d postgres` from the repo root); tests use the `vqt_test` database.
