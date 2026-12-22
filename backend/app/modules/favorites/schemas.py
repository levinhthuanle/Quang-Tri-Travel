from typing import Annotated

from pydantic import StringConstraints

from app.core.schema import ApiModel


class FavoriteInput(ApiModel):
    """Port of favoriteInputSchema (src/app/api/favorites/route.ts @ 33cca9a)."""

    restaurant_id: Annotated[str, StringConstraints(min_length=1)]
