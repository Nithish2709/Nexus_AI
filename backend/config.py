from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Application configuration loaded from environment variables and .env."""

    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    groq_api_key: str = Field(default="", alias="GROQ_API_KEY")
    openrouter_api_key: str = Field(default="", alias="OPENROUTER_API_KEY")

    groq_chat_model: str = Field(default="llama-3.3-70b-versatile", alias="GROQ_CHAT_MODEL")
    groq_whisper_model: str = Field(default="whisper-large-v3-turbo", alias="GROQ_WHISPER_MODEL")
    openrouter_chat_model: str = Field(
        default="meta-llama/llama-3.3-70b-instruct:free",
        alias="OPENROUTER_CHAT_MODEL",
    )
    openrouter_vision_model: str = Field(
        default="google/gemma-3-27b-it:free",
        alias="OPENROUTER_VISION_MODEL",
    )
    gemini_chat_model: str = Field(default="gemini-2.5-flash", alias="GEMINI_CHAT_MODEL")
    gemini_vision_model: str = Field(default="gemini-2.5-flash", alias="GEMINI_VISION_MODEL")

    database_url: str = Field(default="", alias="DATABASE_URL")
    database_path: str = Field(default="./backend/data/app.db", alias="DATABASE_PATH")
    upload_dir: str = Field(default="./backend/data/uploads", alias="UPLOAD_DIR")
    max_upload_mb: int = Field(default=5, alias="MAX_UPLOAD_MB")
    cors_origins: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173",
        alias="CORS_ORIGINS",
    )

    @property
    def resolved_db_path(self) -> Path:
        path = Path(self.database_path)
        return path if path.is_absolute() else (PROJECT_ROOT / path).resolve()

    @property
    def resolved_upload_dir(self) -> Path:
        path = Path(self.upload_dir)
        return path if path.is_absolute() else (PROJECT_ROOT / path).resolve()

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @staticmethod
    def is_key_configured(value: str) -> bool:
        cleaned = (value or "").strip()
        return bool(cleaned) and not cleaned.startswith("your_") and not cleaned.endswith("_here")


@lru_cache
def get_settings() -> Settings:
    return Settings()
