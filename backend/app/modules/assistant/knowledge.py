"""Knowledge documents for retrieval, built from Postgres (places, restaurants, stays, areas).

Each record becomes one or more chunks with a context header and metadata. Places with a description are split into
paragraph chunks of roughly 350-500 tokens (about 1,200-1,800 characters of Vietnamese text); everything else is a
short "card". Nothing is invented: unknown hours, prices or menus are written as "chưa có thông tin" so the model can
say so instead of guessing.
"""

from __future__ import annotations

import re
import uuid
from dataclasses import asdict, dataclass
from typing import Any
from urllib.parse import quote

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.text import slugify
from app.models import Area, MenuCategory, Place, Restaurant, RestaurantType, Stay

CHUNK_TARGET_CHARS = 1500
CHUNK_MAX_CHARS = 1900
PLACEHOLDER_SENTENCE = re.compile(r"\s*Thông tin chi tiết đang được cập nhật\.?\s*")
UUID_NAMESPACE = uuid.UUID("6f0c5d0e-6a52-4b8f-9d4e-1c2b3a4d5e6f")

RESTAURANT_TYPE_VI = {
    RestaurantType.STREET_FOOD: "Quán ăn vặt / ăn đường phố",
    RestaurantType.LOCAL_EATERY: "Quán ăn địa phương",
    RestaurantType.RESTAURANT: "Nhà hàng",
    RestaurantType.CAFE: "Quán cà phê",
    RestaurantType.MARKET_STALL: "Hàng chợ",
    RestaurantType.DESSERT_SHOP: "Quán chè / tráng miệng",
}
# English gloss of the kind of site, from the Vietnamese name (helps English queries such as "beach near ...").
PLACE_KIND_EN = (
    ("bien ", "beach"),
    ("cau treo", "suspension bridge"),
    ("cau ", "bridge"),
    ("dia dao", "tunnels"),
    ("thanh co", "ancient citadel"),
    ("nghia trang", "war cemetery"),
    ("deo ", "mountain pass"),
    ("thac ", "waterfall"),
    ("dao ", "island"),
    ("dinh ", "mountain peak"),
    ("rung ", "forest"),
    ("nha tu", "prison relic"),
    ("cua khau", "border gate"),
    ("den tho", "temple"),
    ("gieng co", "ancient wells"),
    ("san bay", "former airfield"),
    ("mui ", "cape, sea viewpoint"),
    ("ho ", "lake"),
    ("tram ", "wetland"),
    ("thanh dia", "catholic sanctuary"),
    ("dien gio", "wind farm"),
    ("doc ", "historic slope, relic site"),
    ("garden", "garden"),
)


def place_kind_en(name: str) -> str | None:
    folded = f"{fold(name)} "
    labels = [label for key, label in PLACE_KIND_EN if key in folded]
    labels = [label for label in labels if not any(label != other and label in other for other in labels)]
    return ", ".join(dict.fromkeys(labels)) or None


STAY_SERVICES_VI = {"lodging": "lưu trú", "dining": "ăn uống (có nhà hàng)"}


def fold(value: str) -> str:
    """Accent- and case-insensitive text ("Địa đạo Vịnh Mốc" -> "dia dao vinh moc"), as in the places search."""
    return slugify(value or "").replace("-", " ")


def google_maps_url(name: str, address: str | None, latitude: float | None, longitude: float | None) -> str:
    """Same rule as the homepage stay cards: exact coordinates when known, otherwise name + address."""
    if latitude is not None and longitude is not None:
        query = f"{latitude},{longitude}"
    else:
        query = ", ".join(part for part in (name, address, "Quảng Trị") if part)
    return f"https://www.google.com/maps/search/?api=1&query={quote(query, safe='')}"


@dataclass
class Chunk:
    kind: str  # place | restaurant | stay | area
    slug: str
    title: str
    area_slug: str
    area_name: str
    text: str
    chunk_index: int = 0
    href: str | None = None
    maps_url: str | None = None
    image_url: str | None = None
    image_alt: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    phone: str | None = None

    @property
    def source(self) -> str:
        """Stable source id shown to the model (search_result.source) and mapped back for the UI."""
        return self.href or f"{self.kind}:{self.slug}"

    @property
    def uuid(self) -> str:
        return str(uuid.uuid5(UUID_NAMESPACE, f"{self.kind}:{self.slug}:{self.chunk_index}"))

    @property
    def search_text(self) -> str:
        return fold(f"{self.title} {self.area_name} {self.text}")

    def properties(self) -> dict[str, Any]:
        data = asdict(self)
        data["areaSlug"] = data.pop("area_slug")
        data["areaName"] = data.pop("area_name")
        data["chunkIndex"] = data.pop("chunk_index")
        data["mapsUrl"] = data.pop("maps_url")
        data["imageUrl"] = data.pop("image_url")
        data["imageAlt"] = data.pop("image_alt")
        data["source"] = self.source
        data["searchText"] = self.search_text
        return {key: value for key, value in data.items() if value is not None}


def split_paragraphs(text: str, target: int = CHUNK_TARGET_CHARS, limit: int = CHUNK_MAX_CHARS) -> list[str]:
    """Greedy paragraph packing; a paragraph longer than `limit` is split at sentence ends."""
    paragraphs: list[str] = []
    for paragraph in re.split(r"\n\s*\n|\n", text or ""):
        paragraph = " ".join(paragraph.split())
        if not paragraph:
            continue
        while len(paragraph) > limit:
            cut = paragraph.rfind(". ", 0, limit)
            cut = cut + 1 if cut > target // 2 else limit
            paragraphs.append(paragraph[:cut].strip())
            paragraph = paragraph[cut:].strip()
        paragraphs.append(paragraph)

    chunks: list[str] = []
    current = ""
    for paragraph in paragraphs:
        if current and len(current) + 1 + len(paragraph) > target:
            chunks.append(current)
            current = paragraph
        else:
            current = f"{current}\n{paragraph}" if current else paragraph
    if current:
        chunks.append(current)
    return chunks


def _first_image(images) -> tuple[str | None, str | None]:
    ordered = sorted(images, key=lambda image: image.sort_order)
    photos = [image for image in ordered if getattr(image, "kind", "photo") == "photo"]
    image = (photos or ordered or [None])[0]
    return (image.url, image.alt) if image else (None, None)


def place_chunks(place: Place) -> list[Chunk]:
    area = place.area
    image_url, image_alt = _first_image(place.images)
    header = f"Địa danh: {place.name_vi} · Khu vực: {area.name_vi}"
    if place.address:
        header += f" · Địa chỉ: {place.address}"
    base = {
        "kind": "place",
        "slug": place.slug,
        "title": place.name_vi,
        "area_slug": area.slug,
        "area_name": area.name_vi,
        "href": f"/places/{place.slug}",
        "maps_url": google_maps_url(place.name_vi, place.address, place.latitude, place.longitude),
        "image_url": image_url,
        "image_alt": image_alt,
        "latitude": place.latitude,
        "longitude": place.longitude,
    }
    lead = [header]
    if place.name_en and place.name_en != place.name_vi:
        lead.append(f"Tên tiếng Anh: {place.name_en}")
    kind_en = place_kind_en(place.name_vi)
    if kind_en:
        lead.append(f"Loại địa danh (EN): {kind_en}")
    if place.subtitle_vi:
        lead.append(place.subtitle_vi)
    hours = (getattr(place, "opening_hours_vi", None) or "").strip()
    ticket = (getattr(place, "ticket_price_vi", None) or "").strip()
    lead.append(f"Giờ mở cửa: {hours or 'chưa có thông tin'} · Giá vé: {ticket or 'chưa có thông tin'}")
    parts = split_paragraphs(place.description_vi)
    if not parts:
        return [Chunk(**base, text="\n".join([*lead, "Mô tả chi tiết: chưa có thông tin."]))]
    chunks = []
    for index, part in enumerate(parts):
        body = [*lead, part] if index == 0 else [header, part]
        chunks.append(Chunk(**base, chunk_index=index, text="\n".join(body)))
    return chunks


def _price_line(restaurant: Restaurant) -> str:
    if restaurant.has_price_info and restaurant.max_price > 0:
        return f"Giá tham khảo: {restaurant.min_price:,}–{restaurant.max_price:,} đ/người".replace(",", ".")
    return "Giá: chưa có thông tin"


def restaurant_chunk(restaurant: Restaurant) -> Chunk:
    area = restaurant.area
    image_url, image_alt = _first_image(restaurant.images)
    menu_pages = sum(1 for image in restaurant.images if image.kind == "menu")
    has_menu_items = any(category.items for category in restaurant.menu_categories)
    description = PLACEHOLDER_SENTENCE.sub(" ", restaurant.description or "").strip()
    lines = [
        f"Quán ăn: {restaurant.name} · Loại: {RESTAURANT_TYPE_VI.get(restaurant.type, 'Quán ăn')}"
        f" · Khu vực: {area.name_vi}",
        f"Địa chỉ: {restaurant.address or 'chưa có thông tin'}",
    ]
    # The importer's generic "<type> ở <area>." line repeats the header: only real descriptions are kept.
    if description and not (len(description) < 80 and description.endswith(f"ở {area.name_vi}.")):
        lines.append(description)
    for extra in (restaurant.cultural_story, restaurant.eating_tips):
        if extra and extra.strip():
            lines.append(extra.strip())
    if restaurant.tags:
        lines.append("Đặc điểm: " + ", ".join(tag.name for tag in restaurant.tags))
    lines.append(_price_line(restaurant))
    lines.append("Giờ mở cửa: " + ("có trên trang chi tiết" if restaurant.opening_hours else "chưa có thông tin"))
    if has_menu_items:
        lines.append("Thực đơn: có danh sách món trên trang chi tiết.")
    elif menu_pages:
        lines.append(f"Thực đơn: chỉ có ảnh chụp menu ({menu_pages} trang) trên trang chi tiết, chưa có danh sách món.")
    else:
        lines.append("Thực đơn: chưa có thông tin.")
    if restaurant.is_vegetarian_friendly:
        lines.append("Có món chay.")
    return Chunk(
        kind="restaurant",
        slug=restaurant.slug,
        title=restaurant.name,
        area_slug=area.slug,
        area_name=area.name_vi,
        text="\n".join(lines),
        href=f"/restaurants/{restaurant.slug}",
        maps_url=google_maps_url(restaurant.name, restaurant.address, restaurant.latitude, restaurant.longitude),
        image_url=image_url,
        image_alt=image_alt,
        latitude=restaurant.latitude,
        longitude=restaurant.longitude,
        phone=restaurant.phone,
    )


def _stay_kind(name: str) -> str:
    folded = fold(name)
    for key, label in (
        ("homestay", "Homestay"),
        ("resort", "Khu nghỉ dưỡng (resort)"),
        ("nha nghi", "Nhà nghỉ"),
        ("khach san", "Khách sạn"),
        ("hotel", "Khách sạn"),
        ("guest", "Nhà nghỉ (guest house)"),
        ("villa", "Villa"),
    ):
        if key in folded:
            return label
    return "Cơ sở lưu trú"


def stay_chunk(stay: Stay) -> Chunk:
    area = stay.area
    image_url, image_alt = _first_image(stay.images)
    services = [STAY_SERVICES_VI.get(item, item) for item in stay.services or []]
    lines = [
        f"Chỗ nghỉ: {stay.name} · Loại: {_stay_kind(stay.name)} · Khu vực: {area.name_vi}",
        f"Địa chỉ: {stay.address or 'chưa có thông tin'}",
        "Dịch vụ: " + (", ".join(services) if services else "lưu trú"),
        "Giá phòng: chưa có thông tin. Liên hệ trực tiếp cơ sở để hỏi giá và đặt phòng.",
    ]
    return Chunk(
        kind="stay",
        slug=stay.slug,
        title=stay.name,
        area_slug=area.slug,
        area_name=area.name_vi,
        text="\n".join(lines),
        href=None,  # stays have no detail page yet
        maps_url=google_maps_url(stay.name, stay.address, stay.latitude, stay.longitude),
        image_url=image_url,
        image_alt=image_alt,
        latitude=stay.latitude,
        longitude=stay.longitude,
        phone=(stay.phones or [None])[0],
    )


def area_chunk(area: Area, counts: dict[str, int]) -> Chunk:
    lines = [f"Khu vực: {area.name_vi}" + (f" ({area.name_en})" if area.name_en else ""), area.summary_vi]
    if area.description_vi:
        lines.append(area.description_vi)
    lines.append(
        f"Trên Về Quảng Trị: {counts.get('place', 0)} địa danh, {counts.get('restaurant', 0)} quán ăn, "
        f"{counts.get('stay', 0)} chỗ nghỉ."
    )
    return Chunk(
        kind="area",
        slug=area.slug,
        title=area.name_vi,
        area_slug=area.slug,
        area_name=area.name_vi,
        text="\n".join(line for line in lines if line),
        href=None,
        maps_url=google_maps_url(area.name_vi, None, area.latitude, area.longitude),
        image_url=area.cover_image_url or None,
        image_alt=area.cover_image_alt or None,
        latitude=area.latitude,
        longitude=area.longitude,
    )


def area_counts(db: Session) -> dict[str, dict[str, int]]:
    counts: dict[str, dict[str, int]] = {}
    for kind, model, active in (
        ("place", Place, Place.is_active.is_(True) & Place.is_demo.is_(False)),
        ("restaurant", Restaurant, Restaurant.is_active.is_(True) & Restaurant.is_demo.is_(False)),
        ("stay", Stay, Stay.is_active.is_(True) & Stay.is_demo.is_(False)),
    ):
        rows = db.execute(select(model.area_id, func.count()).where(active).group_by(model.area_id))
        for area_id, count in rows:
            counts.setdefault(area_id, {})[kind] = count
    return counts


def build_chunks(db: Session) -> list[Chunk]:
    """Every active, non-demo record of the catalog as retrieval chunks."""
    chunks: list[Chunk] = []
    places = db.scalars(
        select(Place)
        .where(Place.is_active.is_(True), Place.is_demo.is_(False))
        .options(selectinload(Place.area), selectinload(Place.images))
        .order_by(Place.sort_order, Place.slug)
    )
    for place in places:
        chunks.extend(place_chunks(place))
    restaurants = db.scalars(
        select(Restaurant)
        .where(Restaurant.is_active.is_(True), Restaurant.is_demo.is_(False), Restaurant.deleted_at.is_(None))
        .options(
            selectinload(Restaurant.area),
            selectinload(Restaurant.images),
            selectinload(Restaurant.tags),
            selectinload(Restaurant.opening_hours),
            selectinload(Restaurant.menu_categories).selectinload(MenuCategory.items),
        )
        .order_by(Restaurant.slug)
    )
    chunks.extend(restaurant_chunk(restaurant) for restaurant in restaurants)
    stays = db.scalars(
        select(Stay)
        .where(Stay.is_active.is_(True), Stay.is_demo.is_(False))
        .options(selectinload(Stay.area), selectinload(Stay.images))
        .order_by(Stay.slug)
    )
    chunks.extend(stay_chunk(stay) for stay in stays)
    counts = area_counts(db)
    areas = db.scalars(select(Area).where(Area.is_active.is_(True)).order_by(Area.sort_order, Area.slug))
    chunks.extend(area_chunk(area, counts.get(area.id, {})) for area in areas)
    return chunks
