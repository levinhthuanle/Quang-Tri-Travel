"""Backend command line: `uv run python -m app.cli migrate|seed|import-catalog|import-wiki|preflight|...`."""

import argparse
import json
import sys
from pathlib import Path

from sqlalchemy import inspect, text

from app.core.config import get_settings
from app.core.db import SessionLocal, engine

DEV_SECRET = "change-this-development-secret"


ALEMBIC_INI = Path(__file__).resolve().parent.parent / "alembic.ini"
BASELINE_REVISION = "0001_baseline"


def prisma_migrations_covered_by_baseline() -> list[str]:
    """Prisma migration names the Alembic baseline replays (alembic/prisma_sql/*.sql)."""
    sql_dir = ALEMBIC_INI.parent / "alembic" / "prisma_sql"
    return sorted(p.stem for p in sql_dir.glob("*.sql"))


def cmd_migrate() -> int:
    """`alembic upgrade head`, adopting a database previously migrated by Prisma (spec 008 FR-004).

    A Prisma-migrated database already has the baseline schema; it is stamped at the baseline (only when every
    Prisma migration the baseline replays finished successfully) and then upgraded normally.
    """
    from alembic.config import Config

    from alembic import command

    config = Config(str(ALEMBIC_INI))
    with engine.connect() as conn:
        tables = set(inspect(conn).get_table_names())
        if "alembic_version" not in tables and "_prisma_migrations" in tables:
            applied = set(
                conn.scalars(
                    text(
                        "SELECT migration_name FROM _prisma_migrations "
                        "WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL"
                    )
                )
            )
            missing = [name for name in prisma_migrations_covered_by_baseline() if name not in applied]
            if missing:
                print(f"Refusing to adopt the Prisma database: migrations not applied: {', '.join(missing)}")
                return 1
            print(f"Prisma-migrated database detected: stamping {BASELINE_REVISION}.")
            command.stamp(config, BASELINE_REVISION)
    command.upgrade(config, "head")
    print("Migrations up to date.")
    return 0


def cmd_seed() -> int:
    from app.seed.seed import assert_seed_allowed, run_seed

    assert_seed_allowed()
    with SessionLocal() as db:
        summary = run_seed(db)
    for key, value in summary.items():
        print(f"{key:14s} {value}")
    print("Seed complete.")
    return 0


def cmd_import_catalog(directory: str | None) -> int:
    """Load data_clean (real places, stays, restaurants) into the database. Same host guard as the seed."""
    from app.seed.catalog_import import import_catalog
    from app.seed.seed import assert_local_database

    assert_local_database()
    with SessionLocal() as db:
        summary = import_catalog(db, directory)
    skipped = summary.pop("skipped")
    for key, value in summary.items():
        print(f"{key:14s} {value}")
    for item in skipped:
        print(f"skipped        {item['slug']} ({item['reason']})")
    print("Catalog import complete.")
    return 0


def cmd_import_wiki(dry_run: bool) -> int:
    """Add tourist places from Wikidata + vi.wikipedia as hidden drafts (isActive=false) for admin review."""
    from app.seed.seed import assert_local_database
    from app.seed.wiki_import import import_wiki

    assert_local_database()
    with SessionLocal() as db:
        summary = import_wiki(db, dry_run=dry_run)
    print(f"candidates     {summary['candidates']}")
    for key in ("created", "updated", "duplicates"):
        print(f"{key:14s} {len(summary[key])}")
        for item in summary[key]:
            print(f"  - {item}")
    print("Dry run, nothing written." if dry_run else "Wiki import complete (new places are hidden).")
    return 0


def cmd_import_wiki_images(dry_run: bool, per_place: int) -> int:
    """Add Wikimedia Commons photos (with author and licence) to places imported by import-wiki."""
    from app.seed.seed import assert_local_database
    from app.seed.wiki_images import import_wiki_images

    assert_local_database()
    with SessionLocal() as db:
        summary = import_wiki_images(db, per_place=per_place, dry_run=dry_run)
    print(f"places         {summary['places']}")
    print(f"photos         {summary['photos']}")
    for key in ("withPhotos", "withoutPhotos"):
        print(f"{key:14s} {len(summary[key])}")
        for item in summary[key]:
            print(f"  - {item}")
    print("Dry run, nothing written." if dry_run else "Photos imported.")
    return 0


def cmd_import_overture(file: str | None, min_confidence: float, dry_run: bool) -> int:
    """Add food places from Overture Maps (backend/scripts/fetch_overture.py) as hidden restaurants for review."""
    from app.seed.overture_import import import_overture
    from app.seed.seed import assert_local_database

    assert_local_database()
    with SessionLocal() as db:
        summary = import_overture(db, file=file, min_confidence=min_confidence, dry_run=dry_run)
    duplicates = summary.pop("duplicates")
    for key, value in summary.items():
        print(f"{key:14s} {value}")
    print(f"duplicates     {len(duplicates)}")
    for item in duplicates[:40]:
        print(f"  - {item}")
    print("Dry run, nothing written." if dry_run else "Overture import complete (new restaurants are hidden).")
    return 0


def cmd_prune_guests(days: int) -> int:
    """Delete guest rows older than `days` that never saved anything (spec 008: guest rows can pile up from bots)."""
    from datetime import timedelta

    from sqlalchemy import delete, exists, select

    from app.models import Favorite, FoodTour, Review, User
    from app.models.entities import utcnow

    cutoff = utcnow() - timedelta(days=days)
    empty_guest = (
        select(User.id)
        .where(User.is_guest.is_(True), User.created_at < cutoff)
        .where(~exists().where(Favorite.user_id == User.id))
        .where(~exists().where(FoodTour.user_id == User.id))
        .where(~exists().where(Review.user_id == User.id))
    )
    with SessionLocal() as db:
        result = db.execute(delete(User).where(User.id.in_(empty_guest)))
        db.commit()
    print(f"Deleted {result.rowcount} empty guest row(s) older than {days} day(s).")
    return 0


def cmd_index_knowledge() -> int:
    """Rebuild the trip-assistant search index (Weaviate) from the catalog in Postgres. Reads the database only,
    but keeps the local-database guard so an index is never built from (or pointed at) a remote database by mistake."""
    from app.modules.assistant.retrieval import index_knowledge
    from app.seed.seed import assert_local_database

    assert_local_database()
    with SessionLocal() as db:
        summary = index_knowledge(db, recreate=True)
    for key, value in summary.items():
        print(f"{key:14s} {value}")
    print("Knowledge index rebuilt.")
    return 0


def cmd_prune_assistant(days: int | None) -> int:
    """Delete trip-assistant conversations (and their drafts) idle for longer than the retention period."""
    from app.modules.assistant.service import purge_expired

    with SessionLocal() as db:
        deleted = purge_expired(db, days)
    print(f"Deleted {deleted} assistant conversation(s).")
    return 0


def cmd_preflight() -> int:
    """Deployment readiness checks (port of frontend/scripts/preflight.ts, adapted to Alembic)."""
    settings = get_settings()
    checks: list[tuple[str, bool, str, str]] = []  # (name, ok, detail, severity)

    def add(name: str, ok: bool, detail: str, severity: str = "error") -> None:
        checks.append((name, ok, detail, severity))

    add("DATABASE_URL", bool(settings.database_url), "configured" if settings.database_url else "missing")
    secret_ok = len(settings.auth_secret) >= 32 if settings.is_production else bool(settings.auth_secret)
    add(
        "AUTH_SECRET", secret_ok, "use at least 32 characters in production" if settings.is_production else "configured"
    )
    if settings.auth_secret == DEV_SECRET:
        add("AUTH_SECRET safety", False, "the development secret is still configured", "warning")

    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            add("Database connection", True, "PostgreSQL is reachable")
            tables = set(inspect(conn).get_table_names())
            if "alembic_version" not in tables and "_prisma_migrations" in tables:
                add(
                    "Migrations",
                    False,
                    "database was migrated by Prisma: run `uv run python -m app.cli migrate` (see backend/README.md)",
                )
            elif "alembic_version" in tables:
                version = conn.scalar(text("SELECT version_num FROM alembic_version"))
                add("Migrations", True, f"alembic at {version}")
            else:
                add("Migrations", False, "empty database: run `uv run python -m app.cli migrate`")
            if "Area" in tables:
                areas = conn.scalar(text('SELECT count(*) FROM "Area" WHERE "isActive"'))
                restaurants = conn.scalar(text('SELECT count(*) FROM "Restaurant" WHERE "deletedAt" IS NULL'))
                seed_file = Path(__file__).parent / "seed/quang_tri.json"
                expected = len(json.loads(seed_file.read_text(encoding="utf-8"))["areas"])
                add("Tourism areas", areas >= expected, f"{areas}/{expected} active areas")
                add("Restaurants", restaurants >= 20, f"{restaurants}/20 restaurants", "warning")
    except Exception as exc:  # noqa: BLE001
        add("Database connection", False, str(exc).strip().splitlines()[-1] if str(exc).strip() else "unreachable")

    music_dir = Path(__file__).resolve().parent.parent / settings.music_dir
    tracks = [
        p for p in music_dir.glob("*") if p.suffix.lower() in {".aac", ".flac", ".m4a", ".mp3", ".ogg", ".wav", ".webm"}
    ]
    add("Background music", bool(tracks), f"{len(tracks)} file(s) in {music_dir.name}/", "warning")

    failed = 0
    for name, ok, detail, severity in checks:
        marker = "PASS" if ok else ("WARN" if severity == "warning" else "FAIL")
        failed += int(not ok and severity != "warning")
        print(f"{marker} {name}: {detail}")
    print("Preflight checks passed." if failed == 0 else f"{failed} required check(s) failed.")
    return 1 if failed else 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    parser.add_argument(
        "command",
        choices=[
            "migrate",
            "seed",
            "import-catalog",
            "import-wiki",
            "import-wiki-images",
            "import-overture",
            "preflight",
            "prune-guests",
            "index-knowledge",
            "prune-assistant",
        ],
    )
    parser.add_argument(
        "--days", type=int, default=None, help="prune-guests / prune-assistant: minimum age in days (default 30)"
    )
    parser.add_argument("--dry-run", action="store_true", help="import-wiki: show what would change, write nothing")
    parser.add_argument("--per-place", type=int, default=4, help="import-wiki-images: photos per place (default 4)")
    parser.add_argument("--file", default=None, help="import-overture: JSON from scripts/fetch_overture.py")
    parser.add_argument("--min-confidence", type=float, default=0.7, help="import-overture: Overture confidence")
    parser.add_argument("--dir", default=None, help="import-catalog: data_clean directory (default CATALOG_DIR)")
    args = parser.parse_args(argv)
    if args.command == "prune-guests":
        return cmd_prune_guests(args.days if args.days is not None else 30)
    if args.command == "prune-assistant":
        return cmd_prune_assistant(args.days)
    if args.command == "index-knowledge":
        return cmd_index_knowledge()
    if args.command == "import-catalog":
        return cmd_import_catalog(args.dir)
    if args.command == "import-wiki":
        return cmd_import_wiki(args.dry_run)
    if args.command == "import-overture":
        return cmd_import_overture(args.file, args.min_confidence, args.dry_run)
    if args.command == "import-wiki-images":
        return cmd_import_wiki_images(args.dry_run, args.per_place)
    return {"migrate": cmd_migrate, "seed": cmd_seed, "preflight": cmd_preflight}[args.command]()


if __name__ == "__main__":
    sys.exit(main())
