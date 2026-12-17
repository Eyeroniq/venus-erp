from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


# backend/.env, found the same way whichever folder the server is started from
ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, env_file_encoding="utf-8", extra="ignore")

    database_url: str = "postgresql+psycopg2://erp_user:strongpassword123@localhost:5432/erp"
    secret_key: str = "change-me"
    access_token_expire_minutes: int = 60 * 12
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    # e.g. https://venus-erp.*\.vercel\.app to also allow Vercel preview deployments
    cors_origin_regex: str | None = None

    # Initial admin account created by `python -m app.seed`
    seed_admin_username: str = "admin"
    seed_admin_password: str = "admin123"
    # password for the demo staff accounts created by `python -m app.seed --demo`
    seed_demo_password: str = "worker123"

    @property
    def sqlalchemy_url(self) -> str:
        """Hosted Postgres (Neon, Render, Heroku-style) hands out postgres:// or postgresql:// URLs."""
        url = self.database_url
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg2://" + url[len(prefix):]
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
