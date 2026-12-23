import pytest

from app.core.text import slugify
from app.seed.seed import DATA, assert_seed_allowed, run_seed


@pytest.mark.parametrize(
    ("name", "slug"),
    [
        ("Cháo Vạt Giường Bến Sông Son", "chao-vat-giuong-ben-song-son"),
        ("Mực Nháy Bờ Nhật Lệ", "muc-nhay-bo-nhat-le"),
        ("Bánh Ướt Phương Lang Sáng Sớm", "banh-uot-phuong-lang-sang-som"),
        ("Đảo Cồn Cỏ", "dao-con-co"),
        ("  Cà Phê -- Đồi Đỏ!  ", "ca-phe-doi-do"),
        ("Đông Hà – Thành cổ", "dong-ha-thanh-co"),
    ],
)
def test_slugify_matches_the_typescript_seed(name, slug):
    assert slugify(name) == slug


def test_refuses_remote_and_production(monkeypatch):
    from app.core import config

    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@ep-x.neon.tech/db")
    config.get_settings.cache_clear()
    with pytest.raises(SystemExit, match="non-local"):
        assert_seed_allowed()
    monkeypatch.setenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/vqt_test")
    monkeypatch.setenv("APP_ENV", "production")
    config.get_settings.cache_clear()
    with pytest.raises(SystemExit, match="production"):
        assert_seed_allowed()
    config.get_settings.cache_clear()


def test_seed_loads_quang_tri_demo_data(db):
    summary = run_seed(db)
    assert summary["areas"] == len(DATA["areas"]) == 11
    assert summary["restaurants"] == 21
    assert summary["users"] == 40
    assert summary["reviews"] == 140


def test_slug_max_length_does_not_end_with_a_dash():
    assert slugify("Quán Ăn Rất Dài Ở Đông Hà", max_length=11) == "quan-an-rat"


def test_prune_guests_keeps_guests_with_data(db, monkeypatch):
    from datetime import timedelta

    from app import cli
    from app.models import Favorite, User
    from app.models.entities import utcnow
    from tests.factories import make_area, make_restaurant

    old = utcnow() - timedelta(days=40)
    empty = User(id="guest_empty_old", full_name="Khách", is_guest=True, created_at=old)
    recent = User(id="guest_empty_new", full_name="Khách", is_guest=True)
    active = User(id="guest_with_data", full_name="Khách", is_guest=True, created_at=old)
    db.add_all([empty, recent, active])
    db.flush()
    restaurant = make_restaurant(db, make_area(db))
    db.add(Favorite(user_id=active.id, restaurant_id=restaurant.id))
    db.flush()

    class _Factory:  # run the CLI on the test transaction
        def __call__(self):
            return self

        def __enter__(self):
            return db

        def __exit__(self, *exc):
            return False

    monkeypatch.setattr(cli, "SessionLocal", _Factory())
    cli.cmd_prune_guests(30)
    remaining = {u.id for u in db.query(User).filter(User.id.like("guest_%"))}
    assert remaining == {"guest_empty_new", "guest_with_data"}
