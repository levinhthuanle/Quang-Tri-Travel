"""Public restaurant catalog. Public API: `router`, catalog readers and the card builder."""

from app.core.text import vi_sort_key

from .router import router
from .schemas import RestaurantListQuery, ReviewListQuery
from .service import (
    area_summary,
    filter_restaurant_catalog,
    get_restaurant_by_slug_or_id,
    get_restaurant_menu,
    list_catalog_restaurants,
    list_map_restaurants,
    list_restaurant_reviews,
    list_restaurants,
    restaurant_card,
)

__all__ = [
    "RestaurantListQuery",
    "ReviewListQuery",
    "area_summary",
    "filter_restaurant_catalog",
    "get_restaurant_by_slug_or_id",
    "get_restaurant_menu",
    "list_catalog_restaurants",
    "list_map_restaurants",
    "list_restaurant_reviews",
    "list_restaurants",
    "restaurant_card",
    "router",
    "vi_sort_key",
]
