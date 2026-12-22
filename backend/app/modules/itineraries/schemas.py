"""Port of src/modules/itineraries/food-tour-schemas.ts @ 33cca9a."""

from typing import Annotated

from pydantic import Field, StringConstraints

from app.core.schema import ApiModel
from app.models import MealType
from app.modules.recommendations import CoercedDate, RecommendationRequest

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]


class CreateFoodTour(RecommendationRequest):
    """createFoodTourSchema = recommendationRequestSchema + title."""

    title: Title = "Chuyến đi của tôi"


class FoodTourStopInput(ApiModel):
    restaurant_id: Annotated[str, StringConstraints(min_length=1)]
    meal_type: MealType
    planned_arrival_at: CoercedDate
    estimated_meal_minutes: Annotated[int, Field(strict=True, ge=5, le=240)]
    estimated_cost: Annotated[int, Field(strict=True, ge=0, le=20_000_000)]
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=500)]


class UpdateFoodTourPlan(ApiModel):
    """updateFoodTourPlanSchema."""

    title: Title | None = None
    stops: Annotated[list[FoodTourStopInput], Field(min_length=1, max_length=8)]
