import re
from typing import Annotated, Any, Literal

from pydantic import StringConstraints, field_validator, model_validator
from pydantic_core import PydanticCustomError

from app.core.schema import ApiModel
from app.modules.identity import Email

_AVATAR_DATA_URL = re.compile(r"^data:image/(jpeg|jpg|png|webp);base64,", re.IGNORECASE)
# optionalText(max) fields: a blank string means "not provided" (zod transform "" → undefined).
_OPTIONAL_TEXT_KEYS = ("fullName", "full_name", "avatarUrl", "avatar_url", "currentPassword", "current_password")
_OPTIONAL_TEXT_KEYS += ("newPassword", "new_password")


def _text(max_length: int) -> Any:
    return Annotated[str, StringConstraints(strip_whitespace=True, max_length=max_length)]


class UpdateProfileInput(ApiModel):
    """Port of updateProfileSchema (src/modules/profile/profile-schemas.ts @ 33cca9a) + preferredLocale.

    A field left out is "no change". `avatarUrl: null` clears the avatar (it is then in `model_fields_set`).
    """

    full_name: _text(100) | None = None
    email: Email | None = None
    avatar_url: _text(1_000_000) | None = None
    current_password: _text(72) | None = None
    new_password: _text(72) | None = None
    preferred_locale: Literal["vi", "en"] | None = None

    @model_validator(mode="before")
    @classmethod
    def _blank_as_missing(cls, value: Any) -> Any:
        if not isinstance(value, dict):
            return value
        return {
            key: item
            for key, item in value.items()
            if not (key in _OPTIONAL_TEXT_KEYS and isinstance(item, str) and item.strip() == "")
        }

    @field_validator("full_name", "email", "current_password", "new_password", "preferred_locale", mode="wrap")
    @classmethod
    def _null_not_allowed(cls, value: Any, handler: Any) -> Any:
        # zod `.optional()` accepts undefined but not null; only avatarUrl accepts null.
        if value is None:
            raise PydanticCustomError("value_error", "Expected string, received null")
        return handler(value)

    @field_validator("avatar_url")
    @classmethod
    def _avatar_source(cls, value: str | None) -> str | None:
        if value and not (value.startswith(("https://", "http://")) or _AVATAR_DATA_URL.match(value)):
            raise PydanticCustomError("value_error", "Avatar must be an uploaded image or an http(s) URL.")
        return value

    @model_validator(mode="after")
    def _rules(self) -> "UpdateProfileInput":  # noqa: N804 - mode="after" receives the instance
        if not self.model_fields_set:
            raise PydanticCustomError("value_error", "At least one field is required.")
        if self.new_password and len(self.new_password) < 8:
            raise PydanticCustomError("value_error", "New password must be at least 8 characters.")
        if self.new_password and not self.current_password:
            raise PydanticCustomError("value_error", "Current password is required to change password.")
        return self

    @property
    def changes_avatar(self) -> bool:
        return "avatar_url" in self.model_fields_set

    @property
    def changes_credentials(self) -> bool:
        """Email or password fields: account-only (guests get 403 ACCOUNT_REQUIRED)."""
        return self.email is not None or self.new_password is not None or self.current_password is not None
