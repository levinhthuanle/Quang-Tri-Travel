from functools import lru_cache

from pydantic import Field, SecretStr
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
    # Photos uploaded from the admin panel (writable). Docker keeps them on a named volume mounted at /app/uploads.
    uploads_dir: str = "uploads"
    upload_max_bytes: int = 10 * 1024 * 1024
    openrouteservice_api_key: str = ""
    enable_external_routing: bool = False

    # --- Trip assistant (RAG chatbot) ------------------------------------------------------------------------------
    # Kill switch: when false the chat endpoint answers 503 ASSISTANT_DISABLED and the UI hides the assistant.
    assistant_enabled: bool = True
    # "anthropic" (production, ANTHROPIC_API_KEY) or "sap_aicore" (local testing, AICORE_SERVICE_KEY).
    assistant_provider: str = "anthropic"
    assistant_model: str = "claude-opus-5-6"
    # SAP AI Core credentials (provider "sap_aicore" only; never logged). ANTHROPIC_API_KEY is read by the SDK itself.
    aicore_service_key: SecretStr | None = None
    aicore_resource_group: str = "default"
    assistant_effort: str = "medium"
    assistant_max_tokens: int = 4096
    assistant_max_tool_iterations: int = 6
    # Earlier turns replayed to the model (user+assistant pairs); older ones stay stored but are not sent.
    assistant_max_history_turns: int = 20
    assistant_messages_per_day: int = 30  # per actor (guest session or account)
    assistant_global_messages_per_day: int = 2000  # whole site, all actors
    assistant_global_messages_per_month: int = 30000
    assistant_retention_days: int = 30
    weaviate_url: str = "http://localhost:8080"
    weaviate_grpc_port: int = 50051
    weaviate_collection: str = "KnowledgeChunk"
    embedding_model: str = "intfloat/multilingual-e5-small"
    embedding_cache_dir: str = ".embedding-cache"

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
