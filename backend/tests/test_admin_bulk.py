"""Bulk review of imported records: list filters (review/source), POST /api/admin/{resource}/bulk (2026-12-24)."""

import pytest

from app.core.cache import AREAS_CACHE, CATALOG_CACHE, cached, invalidate
from app.models import Place, Restaurant, Stay, UserRole
from app.modules.admin import knowledge
from app.modules.admin.content_schemas import BULK_MAX_IDS
from app.modules.places.service import PLACES_CACHE, STAYS_CACHE
from tests.factories import make_area, make_restaurant, make_user

WIKI = ["source:wikipedia", "license:CC-BY-SA-4.0", "needs_review"]
OVERTURE = ["source:overture", "license:CDLA-Permissive-2.0", "needs_review"]


@pytest.fixture(autouse=True)
def _fresh_caches():
    invalidate(PLACES_CACHE, STAYS_CACHE, CATALOG_CACHE, AREAS_CACHE)
    yield
    invalidate(PLACES_CACHE, STAYS_CACHE, CATALOG_CACHE, AREAS_CACHE)


@pytest.fixture()
def admin(db):
    return make_user(db, role=UserRole.ADMIN)


@pytest.fixture()
def admin_client(login_as, admin):
    return login_as(admin)


def place(db, area, slug, flags=(), active=False, coords=True, **kw) -> Place:
    row = Place(
        area_id=area.id,
        slug=slug,
        name_vi=kw.pop("name_vi", slug),
        address="",
        is_active=active,
        flags=list(flags),
        sources=kw.pop("sources", [f"https://vi.wikipedia.org/wiki/{slug}"]),
        latitude=16.8 if coords else None,
        longitude=107.1 if coords else None,
        **kw,
    )
    db.add(row)
    db.flush()
    return row


def restaurant(db, area, flags=OVERTURE, active=False) -> Restaurant:
    return make_restaurant(db, area, is_active=active, flags=list(flags), sources=["overture:abc"])


def bulk(client, resource, **body):
    return client.post(f"/api/admin/{resource}/bulk", json=body)


# ---------------------------------------------------------------- auth & validation


@pytest.mark.parametrize("resource", ["places", "restaurants", "stays"])
def test_bulk_needs_an_admin(db, client, login_as, resource):
    body = {"ids": ["x"], "action": "publish"}
    assert client.post(f"/api/admin/{resource}/bulk", json=body).status_code == 401
    for role in (UserRole.USER, UserRole.PARTNER, UserRole.MODERATOR):
        assert login_as(make_user(db, role=role)).post(f"/api/admin/{resource}/bulk", json=body).status_code == 403


def test_bulk_validates_the_target(admin_client):
    assert bulk(admin_client, "places", action="publish").status_code == 422  # neither ids nor allMatching
    assert bulk(admin_client, "places", action="publish", ids=[]).status_code == 422
    assert bulk(admin_client, "places", action="publish", ids=["a"], allMatching=True).status_code == 422
    assert bulk(admin_client, "places", action="delete", ids=["a"]).status_code == 422
    too_many = [f"id-{i}" for i in range(BULK_MAX_IDS + 1)]
    assert bulk(admin_client, "places", action="hide", ids=too_many).status_code == 422
    assert bulk(admin_client, "places", action="hide", ids=too_many[:BULK_MAX_IDS]).json()["data"]["updated"] == 0


# ---------------------------------------------------------------- list filters & provenance in responses


def test_list_filters_by_review_and_source(db, admin_client):
    area = make_area(db)
    wiki = place(db, area, "wiki-a", WIKI)
    reviewed = place(db, area, "wiki-b", ["source:wikipedia"], active=True)
    place(db, area, "hand-made", [])
    params = {"areaId": area.id}

    items = admin_client.get("/api/admin/places", params={**params, "review": "needs_review"}).json()["data"]["items"]
    assert [i["id"] for i in items] == [wiki.id]
    assert items[0]["flags"] == WIKI and items[0]["sources"] == ["https://vi.wikipedia.org/wiki/wiki-a"]
    items = admin_client.get("/api/admin/places", params={**params, "source": "wikipedia"}).json()["data"]["items"]
    assert {i["id"] for i in items} == {wiki.id, reviewed.id}
    assert admin_client.get("/api/admin/places", params={**params, "review": "nope"}).status_code == 422
    assert admin_client.get("/api/admin/places", params={**params, "source": "Bad Source!"}).status_code == 422
    detail = admin_client.get(f"/api/admin/places/{wiki.id}").json()["data"]
    assert detail["flags"] == WIKI and detail["sources"]

    r1 = restaurant(db, area)
    restaurant(db, area, flags=[], active=True)
    data = admin_client.get("/api/admin/restaurants", params={**params, "source": "overture"}).json()["data"]
    assert [i["id"] for i in data["items"]] == [r1.id] and data["items"][0]["flags"] == OVERTURE
    assert admin_client.get(f"/api/admin/restaurants/{r1.id}").json()["data"]["sources"] == ["overture:abc"]

    stay = Stay(area_id=area.id, slug="ks-overture", name="KS", flags=["needs_review"], is_active=False)
    db.add(stay)
    db.flush()
    items = admin_client.get("/api/admin/stays", params={**params, "review": "needs_review"}).json()["data"]["items"]
    assert [i["id"] for i in items] == [stay.id] and items[0]["flags"] == ["needs_review"]


# ---------------------------------------------------------------- actions


def test_publish_shows_and_approves_and_records_edits(db, admin_client, admin):
    area = make_area(db)
    a, b = place(db, area, "p-a", WIKI), place(db, area, "p-b", WIKI)
    cached(PLACES_CACHE, 300, lambda: "stale")
    response = bulk(admin_client, "places", action="publish", ids=[a.id, b.id, "missing"])
    assert response.status_code == 200
    assert response.json()["data"] == {"updated": 2, "matched": 2, "skipped": []}
    for row in (a, b):
        db.refresh(row)
        assert row.is_active is True and "needs_review" not in row.flags and "source:wikipedia" in row.flags
        assert set(row.edited_fields) == {"isActive", "flags"} and row.edited_by_id == admin.id
    assert cached(PLACES_CACHE, 300, lambda: "fresh") == "fresh"
    assert ("places", a.id) in knowledge.pending_changes()
    # idempotent: nothing left to change
    assert bulk(admin_client, "places", action="publish", ids=[a.id]).json()["data"]["updated"] == 0


def test_publish_skips_places_without_coordinates(db, admin_client):
    area = make_area(db)
    ok, nowhere = place(db, area, "with-coords", WIKI), place(db, area, "no-coords", WIKI, coords=False)
    data = bulk(admin_client, "places", action="publish", ids=[ok.id, nowhere.id]).json()["data"]
    assert data["updated"] == 1
    assert data["skipped"] == [{"id": nowhere.id, "name": "no-coords", "reason": "NO_COORDINATES"}]
    db.refresh(nowhere)
    assert nowhere.is_active is False and "needs_review" in nowhere.flags and not nowhere.edited_fields
    # approving it (kept hidden) is fine
    assert bulk(admin_client, "places", action="approve", ids=[nowhere.id]).json()["data"]["updated"] == 1


def test_hide_and_approve(db, admin_client):
    area = make_area(db)
    shown = restaurant(db, area, active=True)
    pending = restaurant(db, area)
    cached(CATALOG_CACHE, 300, lambda: "stale")
    data = bulk(admin_client, "restaurants", action="hide", ids=[shown.id, pending.id]).json()["data"]
    assert data["updated"] == 1  # `pending` was already hidden
    db.refresh(shown)
    assert shown.is_active is False and "needs_review" in shown.flags and shown.edited_fields == ["isActive"]
    assert cached(CATALOG_CACHE, 300, lambda: "fresh") == "fresh"

    data = bulk(admin_client, "restaurants", action="approve", ids=[pending.id]).json()["data"]
    assert data["updated"] == 1
    db.refresh(pending)
    assert pending.is_active is False and pending.flags == ["source:overture", "license:CDLA-Permissive-2.0"]
    assert pending.edited_fields == ["flags"]


def test_deleted_restaurants_are_not_touched(db, admin_client):
    from app.models.entities import utcnow

    gone = restaurant(db, make_area(db))
    gone.deleted_at = utcnow()
    db.flush()
    assert bulk(admin_client, "restaurants", action="publish", ids=[gone.id]).json()["data"]["matched"] == 0


def test_all_matching_uses_the_list_filters(db, admin_client):
    area, other = make_area(db), make_area(db)
    target = [restaurant(db, area) for _ in range(3)]
    reviewed = restaurant(db, area, flags=["source:overture"])  # no needs_review: not matched
    elsewhere = restaurant(db, other)
    data = bulk(
        admin_client,
        "restaurants",
        action="publish",
        allMatching=True,
        areaId=area.id,
        review="needs_review",
        source="overture",
        active=False,
    ).json()["data"]
    assert data == {"updated": 3, "matched": 3, "skipped": []}
    for row in [*target, reviewed, elsewhere]:
        db.refresh(row)
    assert all(row.is_active for row in target)
    assert not reviewed.is_active and not elsewhere.is_active

    stays = [Stay(area_id=area.id, slug=f"ks-{i}", name=f"Nhà nghỉ {i}", flags=["needs_review"]) for i in range(2)]
    db.add_all(stays)
    db.flush()
    data = bulk(admin_client, "stays", action="hide", allMatching=True, areaId=area.id, q="nha nghi").json()["data"]
    assert data["matched"] == 2 and data["updated"] == 2


def test_all_matching_is_capped(db, admin_client, monkeypatch):
    from app.modules.admin import content

    area = make_area(db)
    for i in range(3):
        place(db, area, f"cap-{i}", WIKI)
    monkeypatch.setattr(content, "BULK_MAX_MATCHING", 2)
    response = bulk(admin_client, "places", action="publish", allMatching=True, areaId=area.id)
    assert response.status_code == 422 and response.json()["error"]["code"] == "BULK_TOO_MANY"
    assert db.query(Place).filter(Place.area_id == area.id, Place.is_active.is_(True)).count() == 0
