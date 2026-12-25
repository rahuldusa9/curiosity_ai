"""Environment-driven settings for the Curiosity Python backend.

No secret defaults are hardcoded here. Session signing falls back to an
ephemeral CSPRNG key in memory when SESSION_SECRET is unset (matching the
existing Next.js runtime safety pattern).
"""

from __future__ import annotations

import secrets
from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    environment: str = Field(default="development")
    app_origin: str = Field(default="http://localhost:3000")
    cors_origins: str = Field(default="http://localhost:3000,http://127.0.0.1:3000")
    session_secret: str = Field(default_factory=lambda: secrets.token_urlsafe(32))
    internal_api_token: str = Field(default="")

    mongodb_uri: str = Field(default="")
    mongodb_db_name: str = Field(default="curiosity")
    mongodb_vector_index: str = Field(default="concept_embedding_index")

    groq_api_key: str = Field(default="")
    groq_base_url: str = Field(default="https://api.groq.com/openai/v1")
    groq_models: str = Field(default="llama-3.3-70b-versatile,qwen/qwen3-32b")
    groq_timeout_seconds: float = Field(default=35.0, ge=5.0, le=120.0)

    langgraph_checkpoint_enabled: bool = Field(default=True)
    log_level: str = Field(default="INFO")

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]
        # Never allow wildcard origins on credentialed cookie endpoints.
        return [o for o in origins if o != "*"]

    @property
    def groq_model_list(self) -> list[str]:
        return [m.strip() for m in self.groq_models.split(",") if m.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.strip().lower() in {"prod", "production"}


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
