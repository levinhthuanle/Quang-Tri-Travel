"""Saved trips (food tours). Port of src/modules/itineraries/food-tour-service.ts @ 33cca9a.

Response dicts mirror the Prisma payloads (`foodTourDetailInclude`, the list `select`) plus the backend part of
withFoodTourUiMetadata (normalized `totalTravelMinutes` + `summary`, see metadata.py).
"""

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import AppError
from app.core.serialize import plain
from app.models import Area, FoodTour, FoodTourStop, Place, Restaurant, TourStatus
from app.modules.recommendations import (
    engine_transport_mode,
    generate_recommendation,
    list_place_candidates,
    list_recommendation_candidates,
    recommendation_input,
)
from app.modules.routing import estimate_travel_minutes, haversine_distance_km, to_fixed

from .metadata import with_tour_summary
from .schemas import CreateFoodTour, UpdateFoodTourPlan


def _utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def _db_time(value: datetime) -> datetime:
    """Aware datetime -> naive UTC (the columns are `timestamp(3) without time zone`, in UTC)."""
    return value.astimezone(UTC).replace(tzinfo=None) if value.tzinfo else value


# --- payload builders (Prisma shapes) -------------------------------------------------------------------------


def area_summary(area: Area | None) -> dict[str, Any] | None:
    """areaSummarySelect."""
    if area is None:
        return None
    return {
        "id": area.id,
        "slug": area.slug,
        "nameVi": area.name_vi,
        "nameEn": area.name_en,
        "coverImageUrl": area.cover_image_url,
        "coverImageAlt": area.cover_image_alt,
        "coverImageCredit": area.cover_image_credit,
    }


def _restaurant_payload(restaurant: Restaurant) -> dict[str, Any]:
    """Restaurant scalars + `images` (first by sortOrder) + `tags` (by name)."""
    images = sorted(restaurant.images, key=lambda image: image.sort_order)[:1]
    return {
        "id": restaurant.id,
        "areaId": restaurant.area_id,
        "name": restaurant.name,
        "slug": restaurant.slug,
        "description": restaurant.description,
        "culturalStory": restaurant.cultural_story,
        "eatingTips": restaurant.eating_tips,
        "address": restaurant.address,
        "latitude": restaurant.latitude,
        "longitude": restaurant.longitude,
        "type": restaurant.type,
        "priceRange": restaurant.price_range,
        "averageMealMinutes": restaurant.average_meal_minutes,
        "ratingAverage": restaurant.rating_average,
        "ratingCount": restaurant.rating_count,
        "minPrice": restaurant.min_price,
        "maxPrice": restaurant.max_price,
        "hasPriceInfo": restaurant.has_price_info,
        "isVegetarianFriendly": restaurant.is_vegetarian_friendly,
        "isSpicy": restaurant.is_spicy,
        "isActive": restaurant.is_active,
        "isDemo": restaurant.is_demo,
        "createdAt": restaurant.created_at,
        "updatedAt": restaurant.updated_at,
        "deletedAt": restaurant.deleted_at,
        "images": [
            {
                "id": image.id,
                "restaurantId": image.restaurant_id,
                "url": image.url,
                "alt": image.alt,
                "sortOrder": image.sort_order,
                "createdAt": image.created_at,
            }
            for image in images
        ],
        "tags": [
            {"id": tag.id, "restaurantId": tag.restaurant_id, "name": tag.name, "createdAt": tag.created_at}
            for tag in sorted(restaurant.tags, key=lambda tag: tag.name)
        ],
    }


def _place_payload(place: Place) -> dict[str, Any]:
    images = sorted(place.images, key=lambda image: image.sort_order)[:1]
    return {
        "id": place.id,
        "areaId": place.area_id,
        "slug": place.slug,
        "nameVi": place.name_vi,
        "nameEn": place.name_en,
        "subtitleVi": place.subtitle_vi,
        "address": place.address,
        "latitude": place.latitude,
        "longitude": place.longitude,
        "image": {"url": images[0].url, "alt": images[0].alt} if images else None,
    }


def stop_cost_known(stop: FoodTourStop) -> bool:
    """A restaurant stop's cost is known when the restaurant lists prices or the traveller entered an amount."""
    if stop.restaurant is None:
        return False
    return bool(stop.restaurant.has_price_info) or stop.estimated_cost > 0


def _stop_payload(stop: FoodTourStop) -> dict[str, Any]:
    return {
        "id": stop.id,
        "foodTourId": stop.food_tour_id,
        "kind": "place" if stop.place_id else "restaurant",
        "restaurantId": stop.restaurant_id,
        "placeId": stop.place_id,
        "stopOrder": stop.stop_order,
        "mealType": stop.meal_type,
        "plannedArrivalAt": stop.planned_arrival_at,
        "estimatedMealMinutes": stop.estimated_meal_minutes,
        "estimatedTravelMinutes": stop.estimated_travel_minutes,
        "distanceFromPreviousKm": stop.distance_from_previous_km,
        "estimatedCost": stop.estimated_cost,
        "isCostKnown": stop_cost_known(stop),
        "reason": stop.reason,
        "createdAt": stop.created_at,
        "restaurant": _restaurant_payload(stop.restaurant) if stop.restaurant else None,
        "place": _place_payload(stop.place) if stop.place else None,
    }


def tour_detail_payload(tour: FoodTour) -> dict[str, Any]:
    """FoodTour scalars + foodTourDetailInclude, then withFoodTourUiMetadata (backend part)."""
    payload = {
        "id": tour.id,
        "userId": tour.user_id,
        "areaId": tour.area_id,
        "title": tour.title,
        "startAddress": tour.start_address,
        "startLatitude": tour.start_latitude,
        "startLongitude": tour.start_longitude,
        "startAt": tour.start_at,
        "durationHours": tour.duration_hours,
        "numberOfDays": tour.number_of_days,
        "numberOfPeople": tour.number_of_people,
        "budget": tour.budget,
        "transportMode": tour.transport_mode,
        "preferences": tour.preferences,
        "totalCost": tour.total_cost,
        "totalDistanceKm": tour.total_distance_km,
        "totalTravelMinutes": tour.total_travel_minutes,
        "status": tour.status,
        "isDemo": tour.is_demo,
        "createdAt": tour.created_at,
        "updatedAt": tour.updated_at,
        "deletedAt": tour.deleted_at,
        "area": area_summary(tour.area),
        "stops": [_stop_payload(stop) for stop in sorted(tour.stops, key=lambda stop: stop.stop_order)],
    }
    return with_tour_summary(plain(payload))


_DETAIL_OPTIONS = (
    selectinload(FoodTour.area),
    selectinload(FoodTour.stops).selectinload(FoodTourStop.restaurant).selectinload(Restaurant.images),
    selectinload(FoodTour.stops).selectinload(FoodTourStop.restaurant).selectinload(Restaurant.tags),
    selectinload(FoodTour.stops).selectinload(FoodTourStop.place).selectinload(Place.images),
)


def _find_own_tour(db: Session, user_id: str, tour_id: str, *, detail: bool = False) -> FoodTour | None:
    query = select(FoodTour).where(FoodTour.id == tour_id, FoodTour.user_id == user_id, FoodTour.deleted_at.is_(None))
    if detail:
        query = query.options(*_DETAIL_OPTIONS).execution_options(populate_existing=True)
    return db.scalar(query)


# --- service functions ---------------------------------------------------------------------------------------


def resolve_area(db: Session, data: CreateFoodTour) -> Area:
    if not data.area_id and not data.area_slug:
        raise AppError("AREA_NOT_FOUND", "Area not found.", 404)
    query = select(Area).where(Area.is_active.is_(True))
    if data.area_id:
        query = query.where(Area.id == data.area_id)
    if data.area_slug:
        query = query.where(Area.slug == data.area_slug)
    area = db.scalars(query.limit(1)).first()
    if area is None:
        raise AppError("AREA_NOT_FOUND", "Area not found.", 404)
    return area


def generate_and_save_food_tour(db: Session, user_id: str, data: CreateFoodTour) -> dict[str, Any]:
    """`{ tour, result }`; `tour` is None when no stop fits (the router answers 422)."""
    area = resolve_area(db, data)
    candidates = list_recommendation_candidates(db, area_id=area.id)
    result = generate_recommendation(recommendation_input(data), candidates, list_place_candidates(db))
    if not result["stops"]:
        return {"tour": None, "result": result}

    tour = FoodTour(
        user_id=user_id,
        area_id=area.id,
        title=data.title,
        start_address=data.start_address,
        start_latitude=data.start_latitude,
        start_longitude=data.start_longitude,
        start_at=_db_time(data.start_at),
        duration_hours=data.duration_hours,
        number_of_days=data.number_of_days,
        number_of_people=data.number_of_people,
        budget=data.budget,
        transport_mode=data.transport_mode,
        preferences={
            "preferences": list(data.preferences),
            "vegetarian": data.vegetarian,
            "allergies": list(data.allergies),
            "desiredStops": data.desired_stops,
            "maxDistanceKm": data.max_distance_km,
            "mealTypes": [str(meal) for meal in data.meal_types],
        },
        total_cost=result["summary"]["totalCost"],
        total_distance_km=result["summary"]["totalDistanceKm"],
        total_travel_minutes=result["summary"]["totalTravelMinutes"],
        status=TourStatus.SAVED,
        stops=[
            FoodTourStop(
                restaurant_id=stop["restaurant"]["id"] if stop["restaurant"] else None,
                place_id=stop["place"]["id"] if stop["place"] else None,
                stop_order=stop["order"],
                meal_type=stop["mealType"],
                planned_arrival_at=_db_time(datetime.fromisoformat(stop["plannedArrivalAt"].replace("Z", "+00:00"))),
                estimated_meal_minutes=stop["estimatedMealMinutes"],
                estimated_travel_minutes=stop["estimatedTravelMinutes"],
                distance_from_previous_km=stop["distanceFromPreviousKm"],
                estimated_cost=stop["estimatedCost"],
                reason=stop["reason"],
            )
            for stop in result["stops"]
        ],
    )
    db.add(tour)
    db.commit()
    return {"tour": get_user_food_tour(db, user_id, tour.id), "result": result}


def save_planned_trip(db: Session, user_id: str, plan: dict[str, Any]) -> dict[str, Any]:
    """Save an already planned (server-validated) trip, e.g. a trip-assistant draft, as a SAVED tour.

    `plan`: areaId, title, startAddress, startLatitude, startLongitude, startAt (aware datetime), durationHours,
    numberOfDays, numberOfPeople, budget, transportMode, preferences (dict), summary (totalCost, totalDistanceKm,
    totalTravelMinutes) and `stops`: engine stops (generate_recommendation shape) of every day, in visiting order.
    Returns the tour detail payload.
    """
    summary = plan["summary"]
    tour = FoodTour(
        user_id=user_id,
        area_id=plan["areaId"],
        title=plan["title"],
        start_address=plan["startAddress"],
        start_latitude=plan["startLatitude"],
        start_longitude=plan["startLongitude"],
        start_at=_db_time(plan["startAt"]),
        duration_hours=plan["durationHours"],
        number_of_days=plan["numberOfDays"],
        number_of_people=plan["numberOfPeople"],
        budget=plan["budget"],
        transport_mode=plan["transportMode"],
        preferences=plan["preferences"],
        total_cost=summary["totalCost"],
        total_distance_km=summary["totalDistanceKm"],
        total_travel_minutes=summary["totalTravelMinutes"],
        status=TourStatus.SAVED,
        stops=[
            FoodTourStop(
                restaurant_id=stop["restaurant"]["id"] if stop["restaurant"] else None,
                place_id=stop["place"]["id"] if stop["place"] else None,
                stop_order=order,
                meal_type=stop["mealType"],
                planned_arrival_at=_db_time(datetime.fromisoformat(stop["plannedArrivalAt"].replace("Z", "+00:00"))),
                estimated_meal_minutes=stop["estimatedMealMinutes"],
                estimated_travel_minutes=stop["estimatedTravelMinutes"],
                distance_from_previous_km=stop["distanceFromPreviousKm"],
                estimated_cost=stop["estimatedCost"],
                reason=stop["reason"] or "Trip assistant",
            )
            for order, stop in enumerate(plan["stops"], start=1)
        ],
    )
    db.add(tour)
    db.commit()
    return get_user_food_tour(db, user_id, tour.id)


def list_user_food_tours(db: Session, user_id: str) -> list[dict[str, Any]]:
    """listUserFoodTours: the list `select` + `_count`, with `summary.stopCount` = `_count.stops`."""
    tours = db.scalars(
        select(FoodTour)
        .where(FoodTour.user_id == user_id, FoodTour.deleted_at.is_(None))
        .order_by(FoodTour.created_at.desc())
        .options(
            selectinload(FoodTour.area),
            selectinload(FoodTour.stops).selectinload(FoodTourStop.restaurant),
            selectinload(FoodTour.stops).selectinload(FoodTourStop.place),
        )
    ).all()

    items = []
    for tour in tours:
        stops = sorted(tour.stops, key=lambda stop: stop.stop_order)
        payload = plain(
            {
                "id": tour.id,
                "title": tour.title,
                "totalCost": tour.total_cost,
                "totalDistanceKm": tour.total_distance_km,
                "totalTravelMinutes": tour.total_travel_minutes,
                "transportMode": tour.transport_mode,
                "area": area_summary(tour.area),
                "stops": [
                    {
                        "id": stop.id,
                        "kind": "place" if stop.place_id else "restaurant",
                        "restaurant": {"name": stop.restaurant.name, "slug": stop.restaurant.slug}
                        if stop.restaurant
                        else None,
                        "place": {"nameVi": stop.place.name_vi, "nameEn": stop.place.name_en, "slug": stop.place.slug}
                        if stop.place
                        else None,
                        "isCostKnown": stop_cost_known(stop),
                        "distanceFromPreviousKm": stop.distance_from_previous_km,
                        "estimatedTravelMinutes": stop.estimated_travel_minutes,
                    }
                    for stop in stops
                ],
                "_count": {"stops": len(stops)},
            }
        )
        mapped = with_tour_summary(payload)
        mapped["summary"] = {**mapped["summary"], "stopCount": payload["_count"]["stops"]}
        items.append(mapped)
    return items


def get_user_food_tour(db: Session, user_id: str, tour_id: str) -> dict[str, Any] | None:
    tour = _find_own_tour(db, user_id, tour_id, detail=True)
    return tour_detail_payload(tour) if tour else None


def clone_user_food_tour(db: Session, user_id: str, tour_id: str) -> dict[str, Any] | None:
    existing = _find_own_tour(db, user_id, tour_id, detail=True)
    if existing is None:
        return None
    # The TS cloned the mapped tour, so the copy carries the normalized travel total.
    normalized_total = tour_detail_payload(existing)["totalTravelMinutes"]

    cloned = FoodTour(
        user_id=user_id,
        area_id=existing.area_id,
        title=f"{existing.title} (clone)",
        start_address=existing.start_address,
        start_latitude=existing.start_latitude,
        start_longitude=existing.start_longitude,
        start_at=existing.start_at,
        duration_hours=existing.duration_hours,
        number_of_days=existing.number_of_days,
        number_of_people=existing.number_of_people,
        budget=existing.budget,
        transport_mode=existing.transport_mode,
        preferences=existing.preferences,
        total_cost=existing.total_cost,
        total_distance_km=existing.total_distance_km,
        total_travel_minutes=normalized_total,
        status=TourStatus.SAVED,
        stops=[
            FoodTourStop(
                restaurant_id=stop.restaurant_id,
                place_id=stop.place_id,
                stop_order=stop.stop_order,
                meal_type=stop.meal_type,
                planned_arrival_at=stop.planned_arrival_at,
                estimated_meal_minutes=stop.estimated_meal_minutes,
                estimated_travel_minutes=stop.estimated_travel_minutes,
                distance_from_previous_km=stop.distance_from_previous_km,
                estimated_cost=stop.estimated_cost,
                reason=stop.reason,
            )
            for stop in sorted(existing.stops, key=lambda stop: stop.stop_order)
        ],
    )
    db.add(cloned)
    db.commit()
    return get_user_food_tour(db, user_id, cloned.id)


def delete_user_food_tour(db: Session, user_id: str, tour_id: str) -> bool:
    """Soft delete (deletedAt + ARCHIVED). False when the tour is not the caller's."""
    existing = _find_own_tour(db, user_id, tour_id)
    if existing is None:
        return False
    existing.deleted_at = _utcnow()
    existing.status = TourStatus.ARCHIVED
    existing.updated_at = _utcnow()
    db.commit()
    return True


def _invalid_restaurant() -> AppError:
    return AppError("INVALID_TOUR_RESTAURANT", "Every stop must use an active restaurant in this tour area.", 400)


def update_user_food_tour_plan(
    db: Session, user_id: str, tour_id: str, data: UpdateFoodTourPlan
) -> dict[str, Any] | None:
    existing = _find_own_tour(db, user_id, tour_id)
    if existing is None:
        return None

    restaurant_ids = list(dict.fromkeys(stop.restaurant_id for stop in data.stops if stop.restaurant_id))
    query = select(Restaurant).where(
        Restaurant.id.in_(restaurant_ids), Restaurant.is_active.is_(True), Restaurant.deleted_at.is_(None)
    )
    if existing.area_id:
        query = query.where(Restaurant.area_id == existing.area_id)
    restaurant_by_id = {restaurant.id: restaurant for restaurant in db.scalars(query)}
    if len(restaurant_by_id) != len(restaurant_ids):
        raise _invalid_restaurant()

    # Places may be in a neighbouring area (the planner picks sites near the start), so only activity is checked.
    place_ids = list(dict.fromkeys(stop.place_id for stop in data.stops if stop.place_id))
    place_by_id = {
        place.id: place for place in db.scalars(select(Place).where(Place.id.in_(place_ids), Place.is_active.is_(True)))
    }
    if len(place_by_id) != len(place_ids) or any(place.latitude is None for place in place_by_id.values()):
        raise AppError("INVALID_TOUR_PLACE", "Every place stop must use an active place with a location.", 400)

    mode = engine_transport_mode(existing.transport_mode)
    current: Any = {"latitude": existing.start_latitude, "longitude": existing.start_longitude}
    total_cost = 0
    total_distance_km = 0.0
    total_travel_minutes = 0
    new_stops = []
    for index, stop in enumerate(data.stops):
        target: Any = restaurant_by_id[stop.restaurant_id] if stop.restaurant_id else place_by_id[stop.place_id]
        distance_km = haversine_distance_km(current, target)
        travel_minutes = estimate_travel_minutes(distance_km, mode)
        current = target
        # Sightseeing has no price on record: a place stop never adds to the trip cost.
        estimated_cost = stop.estimated_cost if stop.restaurant_id else 0
        total_cost += estimated_cost
        total_distance_km += distance_km
        total_travel_minutes += travel_minutes
        new_stops.append(
            FoodTourStop(
                restaurant_id=stop.restaurant_id,
                place_id=stop.place_id,
                stop_order=index + 1,
                meal_type=stop.meal_type,
                planned_arrival_at=_db_time(stop.planned_arrival_at),
                estimated_meal_minutes=stop.estimated_meal_minutes,
                estimated_travel_minutes=travel_minutes,
                distance_from_previous_km=distance_km,
                estimated_cost=estimated_cost,
                reason=stop.reason,
            )
        )

    # One transaction: drop the old stops first (unique foodTourId+stopOrder), then write the new plan.
    existing.stops.clear()
    db.flush()
    existing.stops.extend(new_stops)
    existing.title = data.title if data.title is not None else existing.title
    existing.total_cost = total_cost
    existing.total_distance_km = to_fixed(total_distance_km, 2)
    existing.total_travel_minutes = total_travel_minutes
    existing.updated_at = _utcnow()
    db.commit()
    return get_user_food_tour(db, user_id, existing.id)
