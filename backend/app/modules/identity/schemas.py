from typing import Annotated

from email_validator import EmailNotValidError, validate_email
from pydantic import AfterValidator, StringConstraints
from pydantic_core import PydanticCustomError

from app.core.schema import ApiModel


def _normalize_email(value: str) -> str:
    """z.string().email().max(255).transform(lowercase + trim)."""
    try:
        validate_email(value, check_deliverability=False)
    except EmailNotValidError as error:
        raise PydanticCustomError("value_error", "Invalid email") from error
    return value.lower().strip()


Email = Annotated[str, StringConstraints(max_length=255), AfterValidator(_normalize_email)]


class LoginInput(ApiModel):
    """Port of loginSchema (src/modules/identity/schemas.ts @ 33cca9a)."""

    email: Email
    password: Annotated[str, StringConstraints(min_length=1, max_length=72)]


class RegisterInput(ApiModel):
    """Port of registerSchema (src/modules/identity/schemas.ts @ 33cca9a)."""

    email: Email
    full_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
    password: Annotated[str, StringConstraints(min_length=8, max_length=72)]
