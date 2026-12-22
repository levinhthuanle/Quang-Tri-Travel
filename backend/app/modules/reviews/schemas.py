from typing import Annotated

from pydantic import Field, StringConstraints

from app.core.schema import ApiModel


class ReviewInput(ApiModel):
    """Port of reviewInputSchema (src/modules/reviews/review-schemas.ts @ 33cca9a)."""

    rating: int = Field(ge=1, le=5, strict=True)
    comment: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=800)]
