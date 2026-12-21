from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.config import get_settings
from app.database import engine
from app.routers import auth, companies, inventory, job_cards, lookups, purchase_orders, quality, stats, tasks, users

app = FastAPI(title="Venus Engineering ERP API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_origin_regex=get_settings().cors_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(IntegrityError)
def integrity_error_handler(_: Request, exc: IntegrityError):
    detail = str(exc.orig).split("\n")[0] if exc.orig else "Database constraint violated"
    return JSONResponse(status_code=409, content={"detail": detail})


for r in (auth, lookups, companies, purchase_orders, tasks, inventory, users, quality, stats, job_cards):
    app.include_router(r.router)


@app.get("/api/health", tags=["health"])
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ok", "database": "ok"}
