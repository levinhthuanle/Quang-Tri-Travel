"""Port of src/modules/itineraries/food-tour-schemas.ts @ 33cca9a."""

from typing import Annotated

from pydantic import Field, StringConstraints, model_validator

from app.core.schema import ApiModel
from app.models import MealType
from app.modules.recommendations import CoercedDate, RecommendationRequest

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]


class CreateFoodTour(RecommendationRequest):
    """createFoodTourSchema = recommendationRequestSchema + title."""

    title: Title = "Chuyến đi của tôi"


class FoodTourStopInput(ApiModel):
    """A restaurant stop (`restaurantId` + `mealType`) or a tourist-place stop (`placeId`, no meal)."""

    restaurant_id: Annotated[str, StringConstraints(min_length=1)] | None = None
    place_id: Annotated[str, StringConstraints(min_length=1)] | None = None
    meal_type: MealType | None = None
    planned_arrival_at: CoercedDate
    estimated_meal_minutes: Annotated[int, Field(strict=True, ge=5, le=240)]
    estimated_cost: Annotated[int, Field(strict=True, ge=0, le=20_000_000)]
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=500)]

    @model_validator(mode="after")
    def _one_target(self) -> "FoodTourStopInput":  # noqa: N804
        if (self.restaurant_id is None) == (self.place_id is None):
            raise ValueError("Set exactly one of restaurantId or placeId.")
        if self.restaurant_id is not None and self.meal_type is None:
            raise ValueError("A restaurant stop needs a mealType.")
        if self.place_id is not None:
            self.meal_type = None
        return self


class UpdateFoodTourPlan(ApiModel):
    """updateFoodTourPlanSchema."""

    title: Title | None = None
    # 8 meals + the sightseeing stops the planner slots between them.
    stops: Annotated[list[FoodTourStopInput], Field(min_length=1, max_length=12)]
