"""
app/config.py — Application Settings (Loaded from .env)
========================================================
WHY THIS FILE EXISTS:
    Instead of scattering `os.getenv(...)` calls across dozens of files
    or hardcoding passwords in Python code, Pydantic Settings loads every
    environment variable once, validates its type (e.g. `int`, `bool`),
    and exposes a clean `settings` object.

HOW TO USE ANYWHERE IN THE BACKEND:
    from app.config import settings
    print(settings.ASYNC_DATABASE_URL)
"""

from functools import lru_cache
from pathlib import Path
from urllib.parse import quote_plus

from pydantic_settings import BaseSettings, SettingsConfigDict


# Resolve `<project-root>/.env` reliably regardless of which folder you run uvicorn from.
#   __file__              -> backend/app/config.py
#   .parent               -> backend/app/
#   .parent.parent        -> backend/
#   .parent.parent.parent -> campus-guide/  (where .env lives)
ENV_FILE_PATH = Path(__file__).resolve().parent.parent.parent / ".env"


class Settings(BaseSettings):
    """Typed configuration model automatically populated from environment / .env."""

    # ── Application ──────────────────────────────────────────────────────────
    APP_NAME: str = "Campus Guide API"
    ENVIRONMENT: str = "local"   # "local" | "production"
    DEBUG: bool = True           # Prints SQL queries & enables /docs when True

    # ── MySQL Database ───────────────────────────────────────────────────────
    DB_HOST: str = "localhost"
    DB_PORT: int = 3306
    DB_USER: str = "root"
    DB_PASSWORD: str = "1234"
    DB_NAME: str = "campus_guide"
    DB_SSL: bool = False         # Set True on Render if hosted MySQL requires TLS/SSL

    # ── JWT Security (Used in Step 3) ────────────────────────────────────────
    SECRET_KEY: str = "change-me-in-env"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # ── CORS (Allowed Browser Origins) ───────────────────────────────────────
    CORS_ORIGINS: str = (
        "http://localhost:5500,"
        "http://127.0.0.1:5500,"
        "https://campus--guide.vercel.app"
    )

    # Tell pydantic-settings where the .env file is and to ignore extra keys
    # (for example, AI keys added later in .env won't break Part 1).
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE_PATH),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def ASYNC_DATABASE_URL(self) -> str:
        """
        Builds the async SQLAlchemy connection string for MySQL (`aiomysql`).

        Why `quote_plus`?
            If a password contains special characters like `@`, `#`, or `/`,
            raw string formatting breaks URL parsing. `quote_plus` escapes
            them safely.
        """
        user = quote_plus(self.DB_USER)
        password = quote_plus(self.DB_PASSWORD)
        return (
            f"mysql+aiomysql://{user}:{password}"
            f"@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}"
            "?charset=utf8mb4"
        )

    @property
    def cors_origins_list(self) -> list[str]:
        """
        Splits comma-separated `CORS_ORIGINS` string into a clean Python list.
        Strips trailing slashes because browser `Origin` headers never include them.
        """
        return [
            origin.strip().rstrip("/")
            for origin in self.CORS_ORIGINS.split(",")
            if origin.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    """
    Cached factory so `.env` is read from disk only once at startup,
    rather than on every import or request.
    """
    return Settings()


# Global settings instance imported by the rest of the app
settings = get_settings()
