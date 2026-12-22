"""Test harness: a real Postgres database (`vqt_test`) built with Alembic, one rolled-back transaction per test.

Services may call `db.commit()`: the session joins the outer transaction with SAVEPOINTs, so nothing leaks.
Requires the local Postgres from docker-compose (`docker compose up -d postgres`).
"""

import os
from collections.abc import Iterator

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

BASE_URL = os.environ.get("TEST_DATABASE_URL", "postgresql+psycopg://postgres:postgres@localhost:5432/vqt_test")
os.environ["DATABASE_URL"] = BASE_URL
os.environ.setdefault("AUTH_SECRET", "test-secret-for-backend-tests-0123456789")
os.environ.setdefault("APP_ENV", "test")

from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from alembic import command  # noqa: E402
from app.core.db import get_db  # noqa: E402
from app.core.security import Session as AuthSession  # noqa: E402
from app.core.security import create_session_token, new_guest_session  # noqa: E402
from app.main import create_app  # noqa: E402


def _ensure_database(url: str) -> None:
    target = make_url(url)
    admin = create_engine(target.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        exists = conn.scalar(text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": target.database})
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{target.database}"'))
    admin.dispose()


@pytest.fixture(scope="session")
def engine():
    _ensure_database(BASE_URL)
    config = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    command.upgrade(config, "head")
    eng = create_engine(BASE_URL, future=True)
    yield eng
    eng.dispose()


@pytest.fixture()
def db(engine) -> Iterator[Session]:
    connection = engine.connect()
    outer = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False)
    try:
        yield session
    finally:
        session.close()
        outer.rollback()
        connection.close()


@pytest.fixture()
def app(db):
    application = create_app()
    application.dependency_overrides[get_db] = lambda: db
    return application


@pytest.fixture()
def client(app) -> TestClient:
    return TestClient(app)


def session_cookie(session: AuthSession) -> dict[str, str]:
    return {"vqt_session": create_session_token(session)}


@pytest.fixture()
def guest_client(app) -> TestClient:
    """A visitor with a brand-new guest session and no database row yet."""
    test_client = TestClient(app)
    test_client.cookies.update(session_cookie(new_guest_session()))
    return test_client


@pytest.fixture()
def login_as(app):
    """login_as(user) -> TestClient carrying an account session for `user` (a models.User)."""

    def factory(user) -> TestClient:
        test_client = TestClient(app)
        session = AuthSession(user_id=user.id, email=user.email, role=user.role.value, is_guest=user.is_guest)
        test_client.cookies.update(session_cookie(session))
        return test_client

    return factory
