import os

# Point the app at a throwaway database before anything imports app.config
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg2://erp_user:strongpassword123@localhost:5433/erp_test"
)
os.environ["SEED_ADMIN_USERNAME"] = "testadmin"
os.environ["SEED_ADMIN_PASSWORD"] = "testadmin-pass"

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text


@pytest.fixture(scope="session")
def client():
    from app.config import get_settings

    get_settings.cache_clear()
    from app.database import SessionLocal, engine

    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public;"))
    command.upgrade(Config("alembic.ini"), "head")

    from app.main import app
    from app.seed import ensure_admin

    with SessionLocal() as db:
        ensure_admin(db)

    c = TestClient(app)
    tok = c.post("/api/auth/login", data={"username": "testadmin", "password": "testadmin-pass"}).json()["access_token"]
    c.headers["Authorization"] = f"Bearer {tok}"
    return c
