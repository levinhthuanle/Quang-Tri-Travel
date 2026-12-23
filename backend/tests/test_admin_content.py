"""API tests for the content admin: places, stays, areas, image galleries, cache invalidation and the importer rule."""

import io
import json

import pytest
from PIL import Image
from sqlalchemy import select

from app.core.cache import AREAS_CACHE, CATALOG_CACHE, cached, invalidate
from app.core.config import get_settings
from app.models import Place, PlaceImage, Restaurant, RestaurantImage, Stay, StayImage, UserRole
from app.modules.admin import knowledge
from app.modules.places.service import PLACES_CACHE, STAYS_CACHE
from app.seed.catalog_import import import_catalog
from tests.factories import make_area, make_restaurant, make_user

# ---------------------------------------------------------------- fixtures & helpers


@pytest.fixture(autouse=True)
def _fresh_caches():
    invalidate(PLACES_CACHE, STAYS_CACHE, CATALOG_CACHE, AREAS_CACHE)
    yield
    invalidate(PLACES_CACHE, STAYS_CACHE, CATALOG_CACHE, AREAS_CACHE)


@pytest.fixture()
def uploads(tmp_path, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "uploads_dir", str(tmp_path / "uploads"))
    monkeypatch.setattr(settings, "media_cache_dir", str(tmp_path / "cache"))
    return tmp_path / "uploads"


@pytest.fixture()
def admin(db):
    return make_user(db, role=UserRole.ADMIN)


@pytest.fixture()
def admin_client(login_as, admin):
    return login_as(admin)


def image_bytes(fmt="JPEG", size=(40, 20), orientation: int | None = None) -> bytes:
    buffer = io.BytesIO()
    image = Image.new("RGB", size, (200, 80, 40))
    kwargs = {}
    if orientation is not None:
        exif = Image.Exif()
        exif[0x0112] = orientation  # Orientation
        exif[0x010F] = "SecretCam"  # Make
        kwargs["exif"] = exif.tobytes()
    image.save(buffer, fmt, **kwargs)
    return buffer.getvalue()


def make_place(db, area, slug="cau-hien-luong-a", **kw) -> Place:
    place = Place(area_id=area.id, slug=slug, name_vi=kw.pop("name_vi", "Cầu Hiền Lương"), address="Bến Hải", **kw)
    place.images = [
        PlaceImage(url="/api/media/catalog/places/x/01.jpg", alt="một", sort_order=0),
        PlaceImage(url="/api/media/catalog/places/x/02.jpg", alt="hai", sort_order=1),
    ]
    db.add(place)
    db.flush()
    return place


def make_stay(db, area, slug="ks-a", **kw) -> Stay:
    stay = Stay(area_id=area.id, slug=slug, name=kw.pop("name", "Khách sạn Sông Hiếu"), phones=["0233 111"], **kw)
    db.add(stay)
    db.flush()
    return stay


def upload(client, resource, record_id, data, content_type="image/jpeg", **params):
    return client.post(
        f"/api/admin/{resource}/{record_id}/images",
        params=params,
        content=data,
        headers={"content-type": content_type},
    )


# ---------------------------------------------------------------- authorization

ENDPOINTS = [
    ("get", "/api/admin/places"),
    ("post", "/api/admin/places"),
    ("get", "/api/admin/places/x"),
    ("patch", "/api/admin/places/x"),
    ("get", "/api/admin/stays"),
    ("post", "/api/admin/stays"),
    ("get", "/api/admin/stays/x"),
    ("patch", "/api/admin/stays/x"),
    ("get", "/api/admin/restaurants/x"),
    ("get", "/api/admin/areas/x"),
    ("patch", "/api/admin/areas/x"),
    ("get", "/api/admin/places/x/images"),
    ("post", "/api/admin/places/x/images"),
    ("put", "/api/admin/stays/x/images/order"),
    ("patch", "/api/admin/restaurants/x/images/y"),
    ("delete", "/api/admin/places/x/images/y"),
]


def _call(client, method, path):
    if method in ("post", "patch", "put"):
        return getattr(client, method)(path, json={})
    return getattr(client, method)(path)


@pytest.mark.parametrize(("method", "path"), ENDPOINTS)
def test_content_endpoints_need_an_admin(db, client, guest_client, login_as, method, path):
    assert _call(client, method, path).status_code == 401
    assert _call(guest_client, method, path).json()["error"]["code"] == "ACCOUNT_REQUIRED"
    for role in (UserRole.USER, UserRole.PARTNER, UserRole.MODERATOR):
        response = _call(login_as(make_user(db, role=role)), method, path)
        assert response.status_code == 403, role


def test_unknown_gallery_resource_is_rejected(admin_client):
    assert admin_client.get("/api/admin/users/x/images").status_code == 422


# ---------------------------------------------------------------- places


def test_place_list_filters_and_accent_insensitive_search(db, admin_client):
    area, other = make_area(db), make_area(db)
    make_place(db, area, "cau-hien-luong-a")
    make_place(db, other, "thanh-co-a", name_vi="Thành Cổ Quảng Trị", is_active=False)

    data = admin_client.get("/api/admin/places", params={"areaId": other.id}).json()["data"]
    assert [p["slug"] for p in data["items"]] == ["thanh-co-a"]
    item = data["items"][0]
    assert item["isActive"] is False and item["imageCount"] == 2
    assert item["image"] == {"url": "/api/media/catalog/places/x/01.jpg", "alt": "một"}
    assert item["area"]["id"] == other.id

    found = admin_client.get("/api/admin/places", params={"q": "hien luong"}).json()["data"]["items"]
    assert "cau-hien-luong-a" in [p["slug"] for p in found]
    inactive = admin_client.get("/api/admin/places", params={"active": "false"}).json()["data"]["items"]
    assert "thanh-co-a" in [p["slug"] for p in inactive]
    assert "cau-hien-luong-a" not in [p["slug"] for p in inactive]
    paged = admin_client.get("/api/admin/places", params={"limit": 1, "areaId": area.id}).json()["data"]
    assert paged["pagination"] == {"page": 1, "limit": 1, "total": 1, "totalPages": 1}


def test_create_place(db, admin_client, admin):
    area = make_area(db)
    response = admin_client.post(
        "/api/admin/places",
        json={"areaId": area.id, "nameVi": "Địa đạo Vịnh Mốc", "latitude": 17.06, "longitude": 107.1},
    )
    assert response.status_code == 201
    data = response.json()["data"]
    assert data["slug"] == "dia-dao-vinh-moc"
    assert data["isActive"] is True and data["isDemo"] is False
    assert data["descriptionVi"] == "" and data["images"] == []
    assert data["editedFields"] == ["created"] and data["editedBy"] == admin.full_name
    again = admin_client.post("/api/admin/places", json={"areaId": area.id, "nameVi": "Địa đạo Vịnh Mốc"})
    assert again.json()["data"]["slug"] == "dia-dao-vinh-moc-2"
    missing = admin_client.post("/api/admin/places", json={"areaId": "nope", "nameVi": "Abc"})
    assert missing.status_code == 404 and missing.json()["error"]["code"] == "AREA_NOT_FOUND"


def test_update_place_tracks_edited_fields_and_clears_values(db, admin_client, admin):
    area, other = make_area(db), make_area(db)
    place = make_place(db, area, latitude=17.0, longitude=107.0, subtitle_vi="Vĩ tuyến 17")
    response = admin_client.patch(
        f"/api/admin/places/{place.id}",
        json={
            "nameVi": "Cầu Hiền Lương – Bến Hải",
            "areaId": other.id,
            "openingHoursVi": "7:00–17:00 hằng ngày",
            "ticketPriceVi": "Miễn phí",
            "subtitleVi": None,
            "latitude": None,
            "longitude": None,
            "address": "Bến Hải",  # unchanged: not recorded as edited
        },
    )
    assert response.status_code == 200, response.json()
    data = response.json()["data"]
    assert data["nameVi"] == "Cầu Hiền Lương – Bến Hải" and data["area"]["id"] == other.id
    assert data["subtitleVi"] is None and data["latitude"] is None
    assert data["openingHoursVi"] == "7:00–17:00 hằng ngày" and data["ticketPriceVi"] == "Miễn phí"
    assert set(data["editedFields"]) == {
        "nameVi",
        "areaId",
        "openingHoursVi",
        "ticketPriceVi",
        "subtitleVi",
        "latitude",
        "longitude",
    }
    db.refresh(place)
    assert place.edited_by_id == admin.id and place.edited_at is not None


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"nameVi": None},
        {"isActive": None},
        {"latitude": 17.0},  # longitude missing
        {"latitude": 100, "longitude": 107},
        {"nameVi": "x"},
    ],
)
def test_update_place_validation(db, admin_client, body):
    place = make_place(db, make_area(db))
    assert admin_client.patch(f"/api/admin/places/{place.id}", json=body).status_code == 422


def test_update_missing_place(admin_client):
    assert admin_client.patch("/api/admin/places/missing", json={"isActive": False}).status_code == 404
    assert admin_client.get("/api/admin/places/missing").status_code == 404


def test_hiding_a_place_updates_the_public_list_and_detail(db, admin_client, client):
    place = make_place(db, make_area(db), "an-di-a")
    assert "an-di-a" in [p["slug"] for p in client.get("/api/places").json()["data"]]  # now cached
    admin_client.patch(f"/api/admin/places/{place.id}", json={"isActive": False})
    assert "an-di-a" not in [p["slug"] for p in client.get("/api/places").json()["data"]]
    assert client.get("/api/places/an-di-a").status_code == 404


def test_public_place_detail_shows_visitor_info(db, admin_client, client):
    place = make_place(db, make_area(db), "gio-mo-cua-a")
    admin_client.patch(
        f"/api/admin/places/{place.id}", json={"openingHoursVi": "8:00–17:00", "ticketPriceVi": "40.000đ"}
    )
    detail = client.get("/api/places/gio-mo-cua-a").json()["data"]
    assert detail["openingHoursVi"] == "8:00–17:00" and detail["ticketPriceVi"] == "40.000đ"


# ---------------------------------------------------------------- stays


def test_stay_crud_and_public_cache(db, admin_client, client):
    area = make_area(db)
    created = admin_client.post(
        "/api/admin/stays",
        json={"areaId": area.id, "name": "Homestay Cồn Cỏ", "phones": ["0912 345 678"], "services": ["lodging"]},
    )
    assert created.status_code == 201
    stay = created.json()["data"]
    assert stay["slug"] == "homestay-con-co" and stay["phones"] == ["0912 345 678"]
    assert "homestay-con-co" in [s["slug"] for s in client.get("/api/stays").json()["data"]]  # cached

    updated = admin_client.patch(
        f"/api/admin/stays/{stay['id']}",
        json={"name": "Homestay Đảo Cồn Cỏ", "services": ["lodging", "dining", "dining"], "phones": []},
    ).json()["data"]
    assert updated["services"] == ["lodging", "dining"] and updated["phones"] == []
    assert {"name", "services", "phones"} <= set(updated["editedFields"])
    names = [s["name"] for s in client.get("/api/stays").json()["data"]]
    assert "Homestay Đảo Cồn Cỏ" in names

    listed = admin_client.get("/api/admin/stays", params={"q": "dao con co"}).json()["data"]["items"]
    assert [s["id"] for s in listed] == [stay["id"]]
    assert admin_client.patch(f"/api/admin/stays/{stay['id']}", json={"services": ["spa"]}).status_code == 422
    assert admin_client.patch(f"/api/admin/stays/{stay['id']}", json={"services": []}).status_code == 422


# ---------------------------------------------------------------- restaurants (content fields)


def test_restaurant_detail_filters_and_new_fields(db, admin_client, admin):
    area, other = make_area(db), make_area(db)
    restaurant = make_restaurant(db, area, phone="0233 000")
    hidden = make_restaurant(db, other, is_active=False)

    by_area = admin_client.get("/api/admin/restaurants", params={"areaId": other.id}).json()["data"]["items"]
    assert [r["id"] for r in by_area] == [hidden.id]
    active = admin_client.get("/api/admin/restaurants", params={"active": "false", "limit": 50}).json()["data"]
    assert hidden.id in [r["id"] for r in active["items"]] and restaurant.id not in [r["id"] for r in active["items"]]

    detail = admin_client.get(f"/api/admin/restaurants/{restaurant.id}").json()["data"]
    assert detail["phone"] == "0233 000" and detail["hasPriceInfo"] is True
    assert detail["images"][0]["kind"] == "photo"

    patched = admin_client.patch(
        f"/api/admin/restaurants/{restaurant.id}",
        json={"areaId": other.id, "hasPriceInfo": False, "phone": "", "name": restaurant.name},
    ).json()["data"]
    assert patched["area"]["id"] == other.id and patched["hasPriceInfo"] is False and patched["phone"] is None
    assert set(patched["editedFields"]) == {"areaId", "hasPriceInfo", "phone"}
    db.refresh(restaurant)
    assert restaurant.edited_by_id == admin.id
    bad_area = admin_client.patch(f"/api/admin/restaurants/{restaurant.id}", json={"areaId": "nope"})
    assert bad_area.status_code == 404


# ---------------------------------------------------------------- areas


def test_area_text_edit_invalidates_caches(db, admin_client):
    area = make_area(db)
    cached(AREAS_CACHE, 300, lambda: "stale")
    cached(PLACES_CACHE, 300, lambda: "stale")
    response = admin_client.patch(
        f"/api/admin/areas/{area.id}", json={"summaryVi": "Vùng đất lửa", "descriptionEn": "Land of fire"}
    )
    assert response.status_code == 200
    data = response.json()["data"]
    assert data["summaryVi"] == "Vùng đất lửa" and data["descriptionEn"] == "Land of fire"
    assert cached(AREAS_CACHE, 300, lambda: "fresh") == "fresh"
    assert cached(PLACES_CACHE, 300, lambda: "fresh") == "fresh"
    assert admin_client.get(f"/api/admin/areas/{area.id}").json()["data"]["summaryVi"] == "Vùng đất lửa"
    # text only: other keys are ignored, required text cannot be cleared
    assert admin_client.patch(f"/api/admin/areas/{area.id}", json={"summaryVi": None}).status_code == 422
    assert admin_client.patch(f"/api/admin/areas/{area.id}", json={"latitude": 1}).status_code == 422


# ---------------------------------------------------------------- images


def test_upload_strips_exif_rotates_and_is_served(db, admin_client, client, uploads):
    place = make_place(db, make_area(db))
    response = upload(admin_client, "places", place.id, image_bytes(orientation=6), alt="Cầu lúc hoàng hôn")
    assert response.status_code == 201, response.json()
    gallery = response.json()["data"]
    assert [image["sortOrder"] for image in gallery] == [0, 1, 2]
    new = gallery[-1]
    assert new["alt"] == "Cầu lúc hoàng hôn"
    assert new["url"].startswith(f"/api/media/uploads/places/{place.id}/") and new["url"].endswith(".jpg")

    stored = uploads / new["url"].removeprefix("/api/media/uploads/")
    with Image.open(stored) as image:
        assert image.size == (20, 40)  # orientation 6 applied
        assert not image.getexif()  # metadata dropped

    original = client.get(new["url"])
    assert original.status_code == 200 and original.headers["content-type"] == "image/jpeg"
    resized = client.get(new["url"], params={"w": 256})
    assert resized.status_code == 200 and resized.headers["content-type"] == "image/webp"
    assert client.get("/api/media/uploads/../../etc/passwd").status_code == 404

    db.refresh(place)
    assert "images" in place.edited_fields


@pytest.mark.parametrize(
    ("fmt", "content_type", "suffix"), [("PNG", "image/png", ".png"), ("WEBP", "image/webp", ".webp")]
)
def test_upload_png_and_webp(db, admin_client, uploads, fmt, content_type, suffix):
    stay = make_stay(db, make_area(db))
    response = upload(admin_client, "stays", stay.id, image_bytes(fmt), content_type=content_type)
    assert response.status_code == 201
    image = response.json()["data"][0]
    assert image["url"].endswith(suffix) and image["alt"] == stay.name  # default alt


def test_upload_rejects_non_images_and_oversized_files(db, admin_client, uploads, monkeypatch):
    place = make_place(db, make_area(db))
    not_image = upload(admin_client, "places", place.id, b"<?php echo 1; ?>")
    assert not_image.status_code == 422 and not_image.json()["error"]["code"] == "INVALID_IMAGE"
    gif = io.BytesIO()
    Image.new("RGB", (4, 4)).save(gif, "GIF")
    assert upload(admin_client, "places", place.id, gif.getvalue()).status_code == 422  # sniffed, not trusted
    wrong_type = upload(admin_client, "places", place.id, image_bytes(), content_type="text/plain")
    assert wrong_type.status_code == 415
    assert upload(admin_client, "places", place.id, b"").status_code == 422

    monkeypatch.setattr(get_settings(), "upload_max_bytes", 1000)
    big = image_bytes(size=(600, 600))
    assert len(big) > 1000
    too_big = upload(admin_client, "places", place.id, big)
    assert too_big.status_code == 413 and too_big.json()["error"]["code"] == "IMAGE_TOO_LARGE"

    assert not uploads.exists() or not any(path.is_file() for path in uploads.rglob("*"))
    assert len(db.scalars(select(PlaceImage).where(PlaceImage.place_id == place.id)).all()) == 2
    assert upload(admin_client, "places", "missing", image_bytes()).status_code in (404, 413)


def test_upload_kind_is_restaurant_only(db, admin_client, uploads):
    area = make_area(db)
    restaurant = make_restaurant(db, area)
    menu = upload(admin_client, "restaurants", restaurant.id, image_bytes(), kind="menu").json()["data"]
    assert menu[-1]["kind"] == "menu" and menu[-1]["alt"] == f"Menu {restaurant.name}"
    place = make_place(db, area)
    assert upload(admin_client, "places", place.id, image_bytes(), kind="menu").status_code == 422


def test_reorder_update_and_delete_images(db, admin_client, uploads):
    place = make_place(db, make_area(db))
    gallery = upload(admin_client, "places", place.id, image_bytes()).json()["data"]
    ids = [image["id"] for image in gallery]

    reordered = admin_client.put(f"/api/admin/places/{place.id}/images/order", json={"ids": ids[::-1]})
    assert reordered.status_code == 200
    assert [image["id"] for image in reordered.json()["data"]] == ids[::-1]  # the upload is the cover now
    for bad in (ids[:2], [*ids, ids[0]], [*ids[:2], "other"]):
        response = admin_client.put(f"/api/admin/places/{place.id}/images/order", json={"ids": bad})
        assert response.status_code == 422 and response.json()["error"]["code"] == "IMAGE_ORDER_MISMATCH"

    patched = admin_client.patch(f"/api/admin/places/{place.id}/images/{ids[0]}", json={"alt": "Ảnh mới"})
    assert next(image for image in patched.json()["data"] if image["id"] == ids[0])["alt"] == "Ảnh mới"
    assert admin_client.patch(f"/api/admin/places/{place.id}/images/{ids[0]}", json={"kind": "menu"}).status_code == 422
    assert admin_client.patch(f"/api/admin/places/{place.id}/images/{ids[0]}", json={"alt": ""}).status_code == 422

    uploaded = uploads / gallery[-1]["url"].removeprefix("/api/media/uploads/")
    assert uploaded.is_file()
    after = admin_client.delete(f"/api/admin/places/{place.id}/images/{ids[-1]}").json()["data"]
    assert [image["id"] for image in after] == [ids[1], ids[0]] and [i["sortOrder"] for i in after] == [0, 1]
    assert not uploaded.exists()  # the uploaded file goes too
    catalog_delete = admin_client.delete(f"/api/admin/places/{place.id}/images/{ids[0]}")
    assert catalog_delete.status_code == 200  # catalog file rows are removed; the read-only file stays

    other = make_place(db, make_area(db), "khac-a")
    foreign = db.scalar(select(PlaceImage.id).where(PlaceImage.place_id == other.id))
    assert admin_client.delete(f"/api/admin/places/{place.id}/images/{foreign}").status_code == 404


def test_restaurant_image_kind_change(db, admin_client):
    restaurant = make_restaurant(db, make_area(db))
    image_id = restaurant.images[0].id
    data = admin_client.patch(f"/api/admin/restaurants/{restaurant.id}/images/{image_id}", json={"kind": "menu"})
    assert data.json()["data"][0]["kind"] == "menu"
    assert db.get(RestaurantImage, image_id).kind == "menu"


def test_gallery_writes_invalidate_public_caches(db, admin_client, uploads):
    restaurant = make_restaurant(db, make_area(db))
    cached(CATALOG_CACHE, 300, lambda: "stale")
    upload(admin_client, "restaurants", restaurant.id, image_bytes())
    assert cached(CATALOG_CACHE, 300, lambda: "fresh") == "fresh"
    stay = make_stay(db, make_area(db))
    cached(STAYS_CACHE, 300, lambda: "stale")
    upload(admin_client, "stays", stay.id, image_bytes())
    assert cached(STAYS_CACHE, 300, lambda: "fresh") == "fresh"


def test_writes_notify_the_knowledge_hook(db, admin_client):
    place = make_place(db, make_area(db))
    admin_client.patch(f"/api/admin/places/{place.id}", json={"descriptionVi": "Mới"})
    assert ("places", place.id) in knowledge.pending_changes()


# ---------------------------------------------------------------- importer keeps admin edits


def _catalog(tmp_path, area_slug):
    root = tmp_path / "catalog_root"
    (root / "catalog").mkdir(parents=True)
    places = [
        {
            "slug": "nha-tho-la-vang-t",
            "nameVi": "Nhà thờ La Vang (gốc)",
            "areaSlug": area_slug,
            "addressVi": "Hải Lăng",
            "descriptionVi": "Mô tả gốc",
            "coordinates": {"lat": 16.7, "lng": 107.2},
            "images": [],
        }
    ]
    hotels = [{"slug": "ks-la-vang-t", "nameVi": "KS La Vang (gốc)", "areaSlug": area_slug, "phones": ["1"]}]
    restaurants = [
        {
            "slug": "quan-la-vang-t",
            "nameVi": "Quán La Vang (gốc)",
            "category": "restaurant",
            "areaSlug": area_slug,
            "addressVi": "Hải Lăng",
            "phones": ["0233"],
            "coordinates": {"lat": 16.7, "lng": 107.2},
            "images": [{"file": "images/restaurants/q/01.jpg"}],
        }
    ]
    for name, rows in (("places", places), ("hotels", hotels), ("restaurants", restaurants)):
        (root / "catalog" / f"{name}.json").write_text(json.dumps(rows), encoding="utf-8")
    return root


def test_importer_does_not_overwrite_admin_edits(db, admin_client, tmp_path, uploads):
    area = make_area(db)
    root = _catalog(tmp_path, area.slug)
    import_catalog(db, str(root))
    place = db.scalar(select(Place).where(Place.slug == "nha-tho-la-vang-t"))
    stay = db.scalar(select(Stay).where(Stay.slug == "ks-la-vang-t"))
    restaurant = db.scalar(select(Restaurant).where(Restaurant.slug == "quan-la-vang-t"))
    assert place.name_vi == "Nhà thờ La Vang (gốc)" and place.edited_fields == []

    admin_client.patch(
        f"/api/admin/places/{place.id}", json={"nameVi": "Trung tâm Hành hương La Vang", "isActive": False}
    )
    admin_client.patch(f"/api/admin/stays/{stay.id}", json={"phones": ["0233 999"]})
    admin_client.patch(f"/api/admin/restaurants/{restaurant.id}", json={"name": "Quán La Vang mới", "phone": "0909"})
    upload(admin_client, "restaurants", restaurant.id, image_bytes())

    summary = import_catalog(db, str(root))
    db.expire_all()
    place, stay, restaurant = db.get(Place, place.id), db.get(Stay, stay.id), db.get(Restaurant, restaurant.id)
    assert place.name_vi == "Trung tâm Hành hương La Vang" and place.is_active is False
    assert place.description_vi == "Mô tả gốc" and place.address == "Hải Lăng"  # unedited fields still imported
    assert stay.phones == ["0233 999"] and stay.name == "KS La Vang (gốc)"
    assert restaurant.name == "Quán La Vang mới" and restaurant.phone == "0909"
    images = db.scalars(select(RestaurantImage).where(RestaurantImage.restaurant_id == restaurant.id)).all()
    assert len(images) == 2 and any(image.url.startswith("/api/media/uploads/") for image in images)
    kept = {item["slug"]: set(item["fields"]) for item in summary["keptAdminEdits"]}
    assert kept["nha-tho-la-vang-t"] == {"name_vi", "is_active"}
    assert {"name", "phone", "images"} <= kept["quan-la-vang-t"]
    assert db.scalars(select(StayImage).where(StayImage.stay_id == stay.id)).all() == []


def test_create_restaurant_without_price_info_has_no_invented_menu(db, admin_client):
    area = make_area(db)
    body = {
        "areaId": area.id,
        "name": "Quán Mới Mở",
        "description": "Đang cập nhật",
        "address": "1 Hùng Vương, Đông Hà",
        "latitude": 16.8,
        "longitude": 107.1,
        "type": "LOCAL_EATERY",
        "priceRange": "MODERATE",
        "minPrice": 0,
        "maxPrice": 0,
        "hasPriceInfo": False,
        "phone": "0233 123",
    }
    data = admin_client.post("/api/admin/restaurants", json=body).json()["data"]
    assert data["menuCategories"] == [] and data["hasPriceInfo"] is False and data["phone"] == "0233 123"
    assert data["editedFields"] == ["created"]
