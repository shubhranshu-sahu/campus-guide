"""
main.py — FastAPI Application Entry Point (Part 1: Step 1 & Step 2)
====================================================================
HOW TO RUN (from inside the `backend/` folder):
    uvicorn main:app --reload

Interactive Swagger API docs (when DEBUG=True):
    http://127.0.0.1:8000/docs

WHAT THIS FILE DOES:
    1. Defines `lifespan()` to check MySQL connectivity on startup and dispose
       of the connection pool cleanly on shutdown.
    2. Creates the `FastAPI` application instance.
    3. Attaches `CORSMiddleware` so your browser frontend can call this API.
    4. Exposes `GET /health` to test that both FastAPI and MySQL are working.
    5. Registers modular routers (added incrementally in Steps 3-5).
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.database import check_db_connection, engine

logger = logging.getLogger("uvicorn.error")

# Importing models ensures SQLAlchemy registers all 4 tables in `Base.metadata`
# right at startup (useful for verification and future tools).
from app import models  # noqa: F401


# ── 1. Application Lifespan (Startup & Shutdown) ─────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Code before `yield` runs ONCE when the server boots.
    Code after `yield` runs ONCE when the server shuts down.
    """
    print(f"\n🚀 Starting {settings.APP_NAME} [{settings.ENVIRONMENT.upper()}]")
    print(f"   Target MySQL -> {settings.DB_HOST}:{settings.DB_PORT}/{settings.DB_NAME}")

    try:
        await check_db_connection()
        print("✅ MySQL async connection verified (SELECT 1 OK)\n")
    except Exception as exc:
        print(f"❌ MySQL connection failed on startup: {exc}\n")
        # Raise so misconfigured DB credentials fail loudly at boot
        raise

    yield  # <-- Server handles HTTP requests while paused here

    await engine.dispose()
    print("👋 MySQL connection pool closed cleanly.")


# ── 2. FastAPI Instance ──────────────────────────────────────────────────────
app = FastAPI(
    title=settings.APP_NAME,
    description=(
        "Modular async FastAPI backend for Campus Guide "
        "(Part 1: Core API, MySQL ORM & Auth)."
    ),
    version="0.1.0",
    lifespan=lifespan,
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url="/redoc" if settings.DEBUG else None,
)


# ── 3. CORS Middleware ───────────────────────────────────────────────────────
# Browsers block JavaScript `fetch()` calls to a different origin (port/domain)
# unless the backend explicitly replies with `Access-Control-Allow-Origin`.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """
    Catches unexpected 500 errors *inside* CORSMiddleware so browsers receive a
    proper JSON error with `Access-Control-Allow-Origin` instead of a fake CORS error.
    """
    logger.exception("Unhandled error on %s %s: %s", request.method, request.url.path, exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "detail": str(exc) if settings.DEBUG else "Internal server error",
        },
    )


# ── 4. Root & Health Endpoints ───────────────────────────────────────────────
@app.api_route("/", methods=["GET", "HEAD"], tags=["Health"])
async def root():
    """Root landing check (supports GET & HEAD for Render/uptime monitors)."""
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "environment": settings.ENVIRONMENT,
        "health": "/health",
    }


@app.api_route("/health", methods=["GET", "HEAD"], tags=["Health"])
async def health_check():
    """
    Verifies both the FastAPI server and the async MySQL database connection.
    Supports both GET and HEAD requests (used by Render & UptimeRobot probes).
    """
    try:
        await check_db_connection()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Database unreachable: {exc}" if settings.DEBUG else "Database unavailable",
        ) from exc

    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "environment": settings.ENVIRONMENT,
        "database": "connected",
    }


# ── 5. API Routers ───────────────────────────────────────────────────────────
from app.routers import auth, colleges, coordinators, data_entries

app.include_router(auth.router)
app.include_router(colleges.router)
app.include_router(coordinators.router)
app.include_router(data_entries.router)
