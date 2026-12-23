# Về Quảng Trị

**Về Quảng Trị** — *"Đi để nhớ, về để thương"* — is a travel platform for Quảng Trị province (including former Quảng Bình):
discover places and local food, plan trips, save favorites and reviews. Vietnamese first, English optional.
It grew out of the Tastetrail food-tour project; product specs live in `specs/` (spec-driven, GitHub Spec Kit layout).

**No sign-in needed.** Every visitor gets a guest session on the first request and can use every feature (favorites,
reviews, trip planning). Creating an account keeps that data; signing in merges it into the account (spec 008).

## Architecture

```text
browser ──► frontend (Next.js 16, :3000) ──/api/* rewrite──► backend (FastAPI, :8000) ──► PostgreSQL 16
                 Server Components ─────── HTTP + forwarded cookies ──┘
```

| Part | Stack | Owns |
| --- | --- | --- |
| `frontend/` | Next.js 16 App Router, React 19, TypeScript, Tailwind 3, next-intl, Leaflet, Vitest | UI, i18n, presentation; mints the guest session cookie (`src/proxy.ts`) |
| `backend/` | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, pytest, uv | Data, business rules, auth, permissions, demo-data policy |
| PostgreSQL | 16 | Single database; schema managed by Alembic |

- The browser only talks to the frontend origin: `/api/*` is rewritten to the backend (first-party cookies, no CORS).
- Response envelope: `{ ok: true, data }` / `{ ok: false, error: { code, message, fields? } }`. The UI localizes `error.code`
  (`frontend/messages/<locale>/errors.json` → `api.<CODE>`).
- The session cookie `vqt_session` is an HS256 JWT signed with `AUTH_SECRET`, **shared by frontend and backend**.
- API contract: `specs/008-fastapi-backend/contracts/api.md`. Constitution: `.specify/memory/constitution.md` (v2.0.0).

```text
.
|-- frontend/                 # Next.js app (src/app, src/components, src/modules = presentation helpers, messages/)
|-- backend/                  # FastAPI app (app/modules/<domain>/router.py + service.py), alembic/, tests/, music/
|-- docker-compose.yml        # postgres + migrate + backend + frontend (+ seed profile)
|-- specs/                    # Product specs (001–008)
`-- docs/
```

## Quick start (Docker)

```bash
docker compose up -d --build                     # postgres, migrate, backend, frontend
docker compose --profile seed run --rm seed      # demo data, first run only (wipes catalog data)
open http://localhost:3000                       # API: http://localhost:8000/docs
```

Other commands:

```bash
docker compose run --rm backend python -m app.cli preflight          # deployment readiness checks
docker compose run --rm backend python -m app.cli prune-guests --days 30   # delete empty old guest rows
docker compose logs -f backend frontend
docker compose down                                                  # add -v to delete the database volume
```

Override values in a root `.env` (`AUTH_SECRET`, `APP_PORT`, `API_PORT`, `SHOW_DEMO_DATA`, `APP_ENV`, ...).

## Local development (without Docker for the apps)

```bash
docker compose up -d postgres

# backend (see backend/README.md)
cd backend && cp .env.example .env && uv sync
uv run python -m app.cli migrate && uv run python -m app.cli seed
uv run uvicorn app.main:app --reload --port 8000

# frontend (another terminal)
cd frontend && cp .env.example .env && npm install
npm run dev                                       # http://localhost:3000
```

`AUTH_SECRET` must be identical in `backend/.env` and `frontend/.env`.

## Main routes

Vietnamese is the default language and has no URL prefix; English lives under `/en` (`frontend/src/i18n/routing.ts`).

| Internal route | Vietnamese URL | English URL | Access |
| --- | --- | --- | --- |
| `/` | `/` | `/en` | Everyone — home dashboard with boards and the visitor's personal board |
| `/restaurants`, `/restaurants/[slug]` | `/quan-an`, `/quan-an/[slug]` | `/en/restaurants`, ... | Everyone |
| `/map` | `/ban-do` | `/en/map` | Everyone |
| `/tour-generator` | `/tao-tour` | `/en/tour-generator` | Everyone |
| `/tours`, `/tours/[id]` | `/chuyen-di`, `/chuyen-di/[id]` | `/en/trips`, ... | Everyone (own trips) |
| `/favorites` | `/yeu-thich` | `/en/favorites` | Everyone (own favorites) |
| `/profile` | `/ho-so` | `/en/profile` | Everyone; guests see a create-account invitation |
| `/login`, `/register` | `/dang-nhap`, `/dang-ky` | `/en/login`, `/en/register` | Everyone |
| `/admin` | `/admin` | `/en/admin` | Admin / Moderator account |

## Roles

| Role | Capabilities |
| --- | --- |
| Guest | Everything a `USER` can do, stored on the guest session (a guest row is created on the first write). |
| `USER` | Same, kept on an account across devices. |
| `MODERATOR` | Review moderation workspace. |
| `ADMIN` | Restaurants, users and reviews administration. |

## Demo data

`python -m app.cli seed` loads **demo data for Quảng Trị** (`backend/app/seed/quang_tri.json`):

- 11 real tourism areas (5 in former Quảng Trị plus Lao Bảo, Hải Lăng, Mỹ Thủy, and 3 in former Quảng Bình) with cover photos (credits in `frontend/public/images/areas/CREDITS.md`).
- 21 **fictional** restaurants serving real local specialties, flagged `isDemo = true`. Never present them as real businesses.
- Demo users, reviews, favorites and saved tours.

The seed wipes catalog data, so it refuses to run with `APP_ENV=production` (unless `ALLOW_DEMO_SEED=true`) or against a
non-local host (unless `ALLOW_REMOTE_SEED=true`). Demo data is shown when `SHOW_DEMO_DATA=true` (default outside
production) and hidden in production.

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@vequangtri.demo` | `VeQuangTri@123` |
| Moderator | `moderator@vequangtri.demo` | `VeQuangTri@123` |
| Partner | `partner@vequangtri.demo` | `VeQuangTri@123` |
| User | `user@vequangtri.demo` | `VeQuangTri@123` |

## Quality gate

```bash
cd backend  && uv run ruff check . && uv run ruff format --check . && uv run pytest
cd frontend && npm run typecheck && npm run lint && npm test && npm run i18n:check && npm run brand:check && npm run build
```

## Deployment

Hosting for the split stack is not decided yet (spec 008); today the target is Docker. `frontend/vercel.json` is kept for a
future frontend-only Vercel deployment, which also needs a publicly hosted backend and `BACKEND_INTERNAL_URL` set **at
build time** (the `/api/*` rewrite is baked into the build). Production needs a strong shared `AUTH_SECRET`
(32+ characters), `APP_ENV=production` and `SHOW_DEMO_DATA=false`.

## Background music

The backend serves real audio files from `backend/music/` (`GET /api/background-music`); the frontend mounts one shared
player (off by default, remembers volume/track). Do not add placeholder audio files.

## Notes

- Uploaded restaurant and avatar images are stored as compressed data URLs (MVP); move them to object storage at scale.
- The trip generator is rule-based (no LLM key needed). Distances use Haversine estimates; OpenRouteService is optional.
