from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration (environment variables, optional backend/.env)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = Field(default="postgresql+psycopg://postgres:postgres@localhost:5432/foodtour")
    auth_secret: str = Field(default="change-this-development-secret")
    environment: str = Field(default="development", alias="APP_ENV")
    show_demo_data: bool | None = None
    music_dir: str = "music"
    # Cleaned real data (places, stays, restaurants, images). Docker mounts it at /data_clean (read-only).
    catalog_dir: str = "../data_clean"
    # Resized catalog images (generated on demand). Docker keeps them on a named volume.
    media_cache_dir: str = ".media-cache"
    openrouteservice_api_key: str = ""
    enable_external_routing: bool = False

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def demo_data_visible(self) -> bool:
        """Demo records are hidden in production unless SHOW_DEMO_DATA=true (constitution, principle V)."""
        if self.show_demo_data is not None:
            return self.show_demo_data
        return not self.is_production

    @property
    def sqlalchemy_url(self) -> str:
        # Accept plain postgres URLs (as used by Prisma/Neon) and select the psycopg 3 driver.
        url = self.database_url.split("?schema=")[0]
        for prefix in ("postgresql://", "postgres://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix) :]
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()
