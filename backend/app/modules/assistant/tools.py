"""Read-only tools of the trip assistant (Anthropic tool definitions + execution).

Every input is validated with Pydantic before running (streamed tool inputs can be truncated). Retrieved catalog
text goes back as `search_result` blocks with citations enabled, so the answer can cite its sources. `plan_trip`
computes the itinerary with the recommendations engine (times, distances, costs never come from the model) and stores
it as a server-side draft.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Area, MealType, Place, RestaurantImage, TransportMode
from app.modules.recommendations import (
    VIETNAM_TZ,
    WARNING_MESSAGES,
    RecommendationInput,
    engine_transport_mode,
    generate_trip,
    list_place_candidates,
    list_recommendation_candidates,
    to_vietnam_time,
)

from .knowledge import area_counts, place_chunks
from .retrieval import KINDS, RetrievalError, SearchHit, get_retriever

logger = logging.getLogger("app.assistant")

UNKNOWN_BUDGET = 20_000_000  # engine ceiling: "no budget given" never filters out a restaurant
DEFAULT_MEALS = [MealType.BREAKFAST, MealType.LUNCH, MealType.SNACK, MealType.DINNER]
ASSISTANT_MAX_DISTANCE_KM = 20.0

WARNING_MESSAGES_VI = {
    "AREA_HAS_NO_STOPS": "Khu vực này chưa có quán ăn hay địa danh nào trên Về Quảng Trị.",
    "NO_RESTAURANTS_IN_AREA": "Khu vực này chưa có quán ăn; lịch trình chỉ gồm các địa danh.",
    "NOT_ENOUGH_RESTAURANTS": "Không đủ quán ăn phù hợp với mọi điều kiện cho tất cả các bữa.",
    "UNKNOWN_PRICES": "Một số quán chưa có thông tin giá nên chưa được tính vào tổng chi phí.",
    "MUST_VISIT_NOT_SCHEDULED": "Một số địa điểm bạn muốn ghé chưa xếp được vào khoảng trống giữa các bữa.",
    "UNKNOWN_PLACE": "Một số địa điểm bạn nêu không có trên Về Quảng Trị nên chưa được đưa vào.",
}
EXTRA_WARNINGS_EN = {"UNKNOWN_PLACE": "Some requested places are not in the Về Quảng Trị catalog and were skipped."}

# --- tool definitions (byte-stable: part of the cached prompt prefix) ------------------------------------------------

TOOLS: list[dict[str, Any]] = [
    {
        "name": "search_catalog",
        "description": (
            "Search the Về Quảng Trị catalog (tourist places, restaurants/cafes, stays, areas of the former Quảng Trị "
            "province). Hybrid keyword + semantic search; accents optional. Returns search results to cite. Use it "
            "before answering any question about places, food, lodging or areas, and to find place slugs for "
            "plan_trip."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "What to look for, in the user's words (vi or en)."},
                "kinds": {
                    "type": "array",
                    "items": {"type": "string", "enum": list(KINDS)},
                    "description": "Optional record kinds to restrict to.",
                },
                "area_slug": {"type": "string", "description": "Optional area slug from list_areas."},
                "limit": {"type": "integer", "minimum": 1, "maximum": 8, "description": "Max records (default 5)."},
            },
            "required": ["query"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_place",
        "description": "Full description of one tourist place by slug (from search_catalog), as citable results.",
        "input_schema": {
            "type": "object",
            "properties": {"slug": {"type": "string"}},
            "required": ["slug"],
            "additionalProperties": False,
        },
    },
    {
        "name": "list_areas",
        "description": "The areas covered by Về Quảng Trị (slug, name, summary, centre, number of places/restaurants/"
        "stays). Use it to map where the user wants to go to an area_slug.",
        "input_schema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "plan_trip",
        "description": (
            "Build a concrete 1-3 day itinerary with the site's planner: meals at restaurants of the area plus "
            "sightseeing places between meals, with arrival times, distances and known costs computed by the server. "
            "Call it once you know the area, the start date, the number of days and of people (ask only for those); "
            "everything else has defaults. Put places the user explicitly asked for in must_visit_place_slugs and "
            "places matching their interests (from search_catalog) in preferred_place_slugs. Returns a draft id and "
            "the schedule; the user sees the itinerary card."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "area_slug": {"type": "string", "description": "Area slug from list_areas (trip base)."},
                "start_date": {"type": "string", "description": "First day, YYYY-MM-DD."},
                "start_time": {"type": "string", "description": "Start of each day, HH:MM, default 07:00."},
                "number_of_days": {"type": "integer", "minimum": 1, "maximum": 3},
                "number_of_people": {"type": "integer", "minimum": 1, "maximum": 20},
                "budget_vnd": {
                    "type": ["integer", "null"],
                    "description": "Total food budget for the group in VND; null when the user did not say.",
                },
                "transport_mode": {
                    "type": "string",
                    "enum": ["MOTORBIKE", "CAR", "BICYCLE", "WALKING", "PUBLIC_TRANSIT"],
                    "description": "Default MOTORBIKE.",
                },
                "meal_types": {
                    "type": "array",
                    "items": {"type": "string", "enum": [meal.value for meal in MealType]},
                    "description": "Meals per day, in order. Default BREAKFAST, LUNCH, SNACK, DINNER.",
                },
                "vegetarian": {"type": "boolean"},
                "allergies": {"type": "array", "items": {"type": "string"}},
                "preferences": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Food style keywords, e.g. seafood, coffee, local-food.",
                },
                "must_visit_place_slugs": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Place slugs the user explicitly wants to visit.",
                },
                "preferred_place_slugs": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Place slugs that match the user's interests (beaches, relics, nature...).",
                },
                "title": {"type": "string", "description": "Short trip title in the user's language."},
            },
            "required": ["area_slug", "start_date", "number_of_days", "number_of_people"],
            "additionalProperties": False,
        },
    },
]
TOOL_NAMES = {tool["name"] for tool in TOOLS}

# --- inputs -----------------------------------------------------------------------------------------------------------

Slug = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


class _Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SearchInput(_Input):
    query: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
    kinds: list[Literal["place", "restaurant", "stay", "area"]] | None = None
    area_slug: Slug | None = None
    limit: Annotated[int, Field(ge=1, le=8)] = 5


class GetPlaceInput(_Input):
    slug: Slug


class ListAreasInput(_Input):
    pass


class PlanTripInput(_Input):
    area_slug: Slug
    start_date: Annotated[str, StringConstraints(pattern=r"^\d{4}-\d{2}-\d{2}$")]
    start_time: Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")] = "07:00"
    number_of_days: Annotated[int, Field(ge=1, le=3)]
    number_of_people: Annotated[int, Field(ge=1, le=20)]
    budget_vnd: Annotated[int, Field(ge=0, le=UNKNOWN_BUDGET)] | None = None
    transport_mode: TransportMode = TransportMode.MOTORBIKE
    meal_types: Annotated[list[MealType], Field(min_length=1, max_length=6)] = Field(
        default_factory=lambda: list(DEFAULT_MEALS)
    )
    vegetarian: bool = False
    allergies: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]] = []
    preferences: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]] = []
    must_visit_place_slugs: Annotated[list[Slug], Field(max_length=8)] = []
    preferred_place_slugs: Annotated[list[Slug], Field(max_length=8)] = []
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)] | None = None

    @field_validator("start_date")
    @classmethod
    def _real_date(cls, value: str) -> str:
        datetime.strptime(value, "%Y-%m-%d")
        return value

    def start_at(self) -> datetime:
        return datetime.fromisoformat(f"{self.start_date}T{self.start_time}:00").replace(tzinfo=VIETNAM_TZ)


INPUT_MODELS: dict[str, type[_Input]] = {
    "search_catalog": SearchInput,
    "get_place": GetPlaceInput,
    "list_areas": ListAreasInput,
    "plan_trip": PlanTripInput,
}

# --- execution context ----------------------------------------------------------------------------------------------


@dataclass
class ToolContext:
    db: Session
    actor_id: str
    conversation_id: str
    locale: str
    # source id (search_result.source) -> UI source item, for everything retrieved in this turn
    known_sources: dict[str, dict[str, Any]] = field(default_factory=dict)
    itinerary: dict[str, Any] | None = None
    save_draft: Any = None  # callable(plan, card) -> draft id (service.create_draft)


class ToolError(Exception):
    pass


def source_item(
    *,
    kind: str,
    slug: str,
    title: str,
    area_name: str,
    href: str | None,
    maps_url: str | None,
    image_url: str | None,
    image_alt: str | None,
) -> dict[str, Any]:
    return {
        "kind": kind,
        "slug": slug,
        "title": title,
        "areaName": area_name,
        "href": href,
        "mapsUrl": maps_url,
        "image": {"url": image_url, "alt": image_alt or title} if image_url else None,
    }


def _search_result(source: str, title: str, texts: list[str]) -> dict[str, Any]:
    return {
        "type": "search_result",
        "source": source,
        "title": title,
        "content": [{"type": "text", "text": text} for text in texts],
        "citations": {"enabled": True},
    }


def _record_line(hit: SearchHit) -> str:
    """Identifiers the model needs for follow-up calls (slugs), on the first content line."""
    return f"[kind={hit.kind} slug={hit.slug} area_slug={hit.area_slug}]"


def run_search(ctx: ToolContext, data: SearchInput) -> list[dict[str, Any]]:
    try:
        hits = get_retriever().search(data.query, kinds=data.kinds, area_slug=data.area_slug, limit=data.limit * 3)
    except RetrievalError as exc:
        raise ToolError(f"Search is temporarily unavailable ({exc}).") from exc
    grouped: dict[str, list[SearchHit]] = {}
    for hit in hits:
        if hit.source not in grouped and len(grouped) >= data.limit:
            continue
        bucket = grouped.setdefault(hit.source, [])
        if len(bucket) < 2:  # at most two chunks per record keeps results diverse
            bucket.append(hit)
    blocks: list[dict[str, Any]] = []
    for source, items in list(grouped.items())[: data.limit]:
        first = items[0]
        ctx.known_sources.setdefault(
            source,
            source_item(
                kind=first.kind,
                slug=first.slug,
                title=first.title,
                area_name=first.area_name,
                href=first.href,
                maps_url=first.maps_url,
                image_url=first.image_url,
                image_alt=first.image_alt,
            ),
        )
        texts = [f"{_record_line(first)}\n{items[0].text}", *[item.text for item in items[1:]]]
        blocks.append(_search_result(source, first.title, texts))
    if not blocks:
        return [{"type": "text", "text": "No matching records in the catalog."}]
    return blocks


def run_get_place(ctx: ToolContext, data: GetPlaceInput) -> list[dict[str, Any]]:
    place = ctx.db.scalar(
        select(Place)
        .where(Place.slug == data.slug, Place.is_active.is_(True), Place.is_demo.is_(False))
        .options(selectinload(Place.area), selectinload(Place.images))
    )
    if place is None:
        raise ToolError(f"No place with slug '{data.slug}'. Use search_catalog to find the right slug.")
    chunks = place_chunks(place)
    first = chunks[0]
    ctx.known_sources.setdefault(
        first.source,
        source_item(
            kind="place",
            slug=place.slug,
            title=place.name_vi,
            area_name=first.area_name,
            href=first.href,
            maps_url=first.maps_url,
            image_url=first.image_url,
            image_alt=first.image_alt,
        ),
    )
    meta = f"[kind=place slug={place.slug} area_slug={first.area_slug} has_location={place.latitude is not None}]"
    texts = [f"{meta}\n{chunks[0].text}", *[chunk.text for chunk in chunks[1:]]]
    return [_search_result(first.source, place.name_vi, texts)]


def run_list_areas(ctx: ToolContext, _: ListAreasInput) -> list[dict[str, Any]]:
    counts = area_counts(ctx.db)
    areas = ctx.db.scalars(select(Area).where(Area.is_active.is_(True)).order_by(Area.sort_order, Area.slug))
    payload = [
        {
            "slug": area.slug,
            "name": area.name_vi,
            "nameEn": area.name_en,
            "summary": area.summary_vi,
            "places": counts.get(area.id, {}).get("place", 0),
            "restaurants": counts.get(area.id, {}).get("restaurant", 0),
            "stays": counts.get(area.id, {}).get("stay", 0),
        }
        for area in areas
    ]
    return [{"type": "text", "text": json.dumps({"areas": payload}, ensure_ascii=False)}]


def _restaurant_images(db: Session, ids: list[str]) -> dict[str, dict[str, str]]:
    images: dict[str, dict[str, str]] = {}
    rows = db.scalars(
        select(RestaurantImage)
        .where(RestaurantImage.restaurant_id.in_(ids), RestaurantImage.kind == "photo")
        .order_by(RestaurantImage.sort_order)
    )
    for image in rows:
        images.setdefault(image.restaurant_id, {"url": image.url, "alt": image.alt})
    return images


def _hhmm(iso_value: str) -> str:
    return to_vietnam_time(datetime.fromisoformat(iso_value.replace("Z", "+00:00"))).strftime("%H:%M")


def run_plan_trip(ctx: ToolContext, data: PlanTripInput) -> list[dict[str, Any]]:
    area = ctx.db.scalar(select(Area).where(Area.slug == data.area_slug, Area.is_active.is_(True)))
    if area is None:
        raise ToolError(f"Unknown area_slug '{data.area_slug}'. Call list_areas for valid slugs.")

    requested = list(dict.fromkeys([*data.must_visit_place_slugs, *data.preferred_place_slugs]))
    places = {
        place.slug: place
        for place in ctx.db.scalars(
            select(Place).where(Place.slug.in_(requested), Place.is_active.is_(True), Place.is_demo.is_(False))
        )
    }
    unknown_slugs = [slug for slug in requested if slug not in places]
    must_ids = [places[slug].id for slug in data.must_visit_place_slugs if slug in places]
    wanted_ids = [places[slug].id for slug in requested if slug in places and places[slug].latitude is not None]

    engine_input = RecommendationInput(
        start={"latitude": area.latitude, "longitude": area.longitude},
        start_at=data.start_at(),
        budget=data.budget_vnd if data.budget_vnd is not None else UNKNOWN_BUDGET,
        number_of_people=data.number_of_people,
        transport_mode=engine_transport_mode(data.transport_mode),
        preferences=list(data.preferences),
        vegetarian=data.vegetarian,
        allergies=list(data.allergies),
        desired_stops=len(data.meal_types),
        max_distance_km=ASSISTANT_MAX_DISTANCE_KM,
        meal_types=[str(meal) for meal in data.meal_types],
        must_visit_place_ids=tuple(wanted_ids),
    )
    candidates = list_recommendation_candidates(ctx.db, area_id=area.id)
    trip = generate_trip(engine_input, data.number_of_days, candidates, list_place_candidates(ctx.db))

    scheduled_place_ids = {stop["place"]["id"] for day in trip["days"] for stop in day["stops"] if stop["place"]}
    codes = [code for code in trip["warningCodes"] if code != "MUST_VISIT_NOT_SCHEDULED"]
    missing_must = [pid for pid in must_ids if pid not in scheduled_place_ids]
    if missing_must:
        codes.append("MUST_VISIT_NOT_SCHEDULED")
    if any(slug in data.must_visit_place_slugs for slug in unknown_slugs):
        codes.append("UNKNOWN_PLACE")
    if not any(day["stops"] for day in trip["days"]):
        raise ToolError("No restaurant or place fits these constraints in this area. Suggest relaxing them.")

    card, model_view, plan = _build_outputs(ctx, data, area, trip, codes, places, missing_must, unknown_slugs)
    draft_id = ctx.save_draft(plan, card)
    card["draftId"] = draft_id
    model_view["draftId"] = draft_id
    ctx.itinerary = card
    return [{"type": "text", "text": json.dumps(model_view, ensure_ascii=False)}]


def _build_outputs(
    ctx: ToolContext,
    data: PlanTripInput,
    area: Area,
    trip: dict[str, Any],
    codes: list[str],
    places: dict[str, Place],
    missing_must: list[str],
    unknown_slugs: list[str],
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    english = ctx.locale == "en"
    area_name = (area.name_en if english and area.name_en else area.name_vi) or area.name_vi
    restaurant_ids = [stop["restaurant"]["id"] for day in trip["days"] for stop in day["stops"] if stop["restaurant"]]
    images = _restaurant_images(ctx.db, restaurant_ids)
    place_ids = [stop["place"]["id"] for day in trip["days"] for stop in day["stops"] if stop["place"]]
    place_rows = (
        {place.id: place for place in ctx.db.scalars(select(Place).where(Place.id.in_(place_ids)))} if place_ids else {}
    )
    title = data.title or (
        f"{data.number_of_days} days in {area_name}" if english else f"{data.number_of_days} ngày ở {area.name_vi}"
    )

    card_days = []
    model_days = []
    all_stops: list[dict[str, Any]] = []
    for day in trip["days"]:
        card_stops = []
        model_stops = []
        for stop in day["stops"]:
            all_stops.append(stop)
            if stop["kind"] == "restaurant":
                restaurant = stop["restaurant"]
                name, slug = restaurant["name"], restaurant["slug"]
                href = f"/restaurants/{slug}"
                image = images.get(restaurant["id"])
                cost = stop["estimatedCost"] if stop["isCostKnown"] else None
            else:
                place = stop["place"]
                name = (place["nameEn"] if english and place.get("nameEn") else place["nameVi"]) or place["nameVi"]
                slug = place["slug"]
                href = f"/places/{slug}"
                image = place.get("image")
                cost = None
            card_stops.append(
                {
                    "kind": stop["kind"],
                    "slug": slug,
                    "name": name,
                    "href": href,
                    "arrivalAt": stop["plannedArrivalAt"],
                    "durationMinutes": stop["estimatedMealMinutes"],
                    "mealType": stop["mealType"],
                    "cost": cost,
                    "isCostKnown": bool(stop["isCostKnown"]) if stop["kind"] == "restaurant" else False,
                    "image": image,
                }
            )
            model_stop = {
                "time": _hhmm(stop["plannedArrivalAt"]),
                "kind": stop["kind"],
                "name": name,
                "slug": slug,
                "meal": stop["mealType"],
                "minutes": stop["estimatedMealMinutes"],
                "travelMinutesFromPrevious": stop["estimatedTravelMinutes"],
                "kmFromPrevious": round(stop["distanceFromPreviousKm"], 1),
                "costVnd": cost,
            }
            if stop["kind"] == "place":
                row = place_rows.get(stop["place"]["id"])
                model_stop["openingHours"] = (row.opening_hours_vi if row else None) or "no information on record"
                model_stop["ticketPrice"] = (row.ticket_price_vi if row else None) or "no information on record"
            model_stops.append(model_stop)
        card_days.append({"day": day["day"], "date": day["date"], "stops": card_stops})
        model_days.append({"day": day["day"], "date": day["date"], "stops": model_stops})

    summary = trip["summary"]
    all_unknown = summary["restaurantStops"] == summary["unknownCostStops"]
    messages = WARNING_MESSAGES if english else WARNING_MESSAGES_VI
    warnings = [messages.get(code) or EXTRA_WARNINGS_EN.get(code, code) for code in codes]
    card = {
        "draftId": None,
        "title": title,
        "areaName": area_name,
        "numberOfDays": data.number_of_days,
        "summary": {
            "totalDistanceKm": summary["totalDistanceKm"],
            "totalCost": None if all_unknown else summary["totalCost"],
            "unknownCostStops": summary["unknownCostStops"],
        },
        "days": card_days,
        "warnings": warnings,
        "warningCodes": codes,
    }
    id_to_name = {place.id: place.name_vi for place in places.values()}
    model_view = {
        "draftId": None,
        "title": title,
        "area": area.name_vi,
        "startPoint": f"centre of {area.name_vi} (no start address given)",
        "days": model_days,
        "totals": {
            "distanceKm": summary["totalDistanceKm"],
            "knownFoodCostVnd": None if all_unknown else summary["totalCost"],
            "restaurantsWithoutPrice": summary["unknownCostStops"],
            "travelMinutes": summary["totalTravelMinutes"],
        },
        "warningCodes": codes,
        "requestedPlacesNotScheduled": [id_to_name.get(pid, pid) for pid in missing_must],
        "unknownPlaceSlugs": unknown_slugs,
        "notes": "Times and distances are server estimates (straight-line based); sightseeing visits are a 60-minute "
        "planning estimate; place opening hours / ticket prices are only what each stop lists (not checked against the \
schedule, not included in costs). The user already sees this itinerary as a "
        "card with a save button: summarise it briefly, do not repeat every number.",
    }
    plan = {
        "areaId": area.id,
        "title": title,
        "startAddress": f"{area.name_vi} (trung tâm)",
        "startLatitude": area.latitude,
        "startLongitude": area.longitude,
        "startAt": data.start_at().isoformat(),
        "durationHours": 12,
        "numberOfDays": data.number_of_days,
        "numberOfPeople": data.number_of_people,
        "budget": data.budget_vnd or 0,
        "transportMode": data.transport_mode.value,
        "preferences": {
            "preferences": list(data.preferences),
            "vegetarian": data.vegetarian,
            "allergies": list(data.allergies),
            "desiredStops": len(data.meal_types),
            "maxDistanceKm": ASSISTANT_MAX_DISTANCE_KM,
            "mealTypes": [str(meal) for meal in data.meal_types],
            "mustVisitPlaceSlugs": list(data.must_visit_place_slugs),
            "budgetUnknown": data.budget_vnd is None,
            "source": "assistant",
        },
        "summary": {
            "totalCost": summary["totalCost"],
            "totalDistanceKm": summary["totalDistanceKm"],
            "totalTravelMinutes": summary["totalTravelMinutes"],
        },
        "stops": all_stops,
    }
    return card, model_view, plan


RUNNERS = {
    "search_catalog": run_search,
    "get_place": run_get_place,
    "list_areas": run_list_areas,
    "plan_trip": run_plan_trip,
}


def execute_tool(ctx: ToolContext, name: str, raw_input: Any) -> tuple[list[dict[str, Any]], bool]:
    """Run one tool call. Returns (tool_result content, is_error); never raises for bad input or a failed tool."""
    model = INPUT_MODELS.get(name)
    if model is None:
        return [{"type": "text", "text": f"Unknown tool '{name}'."}], True
    try:
        data = model.model_validate(raw_input if isinstance(raw_input, dict) else {})
    except ValidationError as exc:
        problems = "; ".join(f"{'.'.join(map(str, err['loc'])) or 'input'}: {err['msg']}" for err in exc.errors())
        return [{"type": "text", "text": f"Invalid input: {problems}"}], True
    try:
        return RUNNERS[name](ctx, data), False
    except ToolError as exc:
        return [{"type": "text", "text": str(exc)}], True
    except Exception:  # noqa: BLE001 - a failing tool must not break the conversation
        logger.exception("assistant tool %s failed", name)
        ctx.db.rollback()
        return [{"type": "text", "text": f"The {name} tool failed unexpectedly. Answer without it."}], True
