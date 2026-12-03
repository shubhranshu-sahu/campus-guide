"""
app/database.py — Async SQLAlchemy Engine, Session Factory & Dependency
=======================================================================
WHY THIS FILE EXISTS:
    Every API request that reads or writes MySQL needs a database session.
    Opening a raw TCP connection per request would be slow and leak memory.
    Instead, this module sets up:
      1. `engine`            -> Manages a reusable pool of async MySQL connections.
      2. `AsyncSessionLocal` -> Factory that creates lightweight sessions from the pool.
      3. `get_db()`          -> FastAPI dependency that opens a session per request,
                                commits automatically if everything succeeds,
                                rolls back if an exception happens, and closes safely.
      4. `check_db_connection()` -> Helper used by startup & `/health` to ping MySQL.

HOW TO USE IN A ROUTER (Steps 3-5):
    from fastapi import Depends
    from sqlalchemy import select
    from sqlalchemy.ext.asyncio import AsyncSession
    from app.database import get_db

    @router.get("/example")
    async def example(db: AsyncSession = Depends(get_db)):
        result = await db.execute(select(College))
        return result.scalars().all()
"""

import ssl
from collections.abc import AsyncGenerator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.config import settings


# ── 1. Async Engine (Connection Pool) ────────────────────────────────────────
# - echo=settings.DEBUG: Logs generated SQL to the terminal during local dev
#   so you can literally watch what SQLAlchemy executes on MySQL.
# - pool_pre_ping=False: Avoids an `aiomysql` + SQLAlchemy version mismatch on
#   `AsyncAdapt_aiomysql_connection.ping()` missing `reconnect` on pooled reuse.
# - pool_recycle=300: Proactively refreshes connections older than 5 minutes
#   so hosted MySQL servers (e.g. AlwaysData) never drop idle connections.
# - connect_args: Enables TLS automatically when `DB_SSL=True` for cloud MySQL.
_connect_args = {"ssl": ssl.create_default_context()} if settings.DB_SSL else {}

engine = create_async_engine(
    settings.ASYNC_DATABASE_URL,
    echo=settings.DEBUG,
    pool_pre_ping=False,
    pool_recycle=300,
    pool_size=5,
    max_overflow=5,
    connect_args=_connect_args,
)


# ── 2. Async Session Factory ─────────────────────────────────────────────────
# - expire_on_commit=False: CRITICAL for async SQLAlchemy!
#   By default, SQLAlchemy "expires" Python object attributes after `commit()`,
#   forcing a hidden lazy DB reload on the next attribute read. In async code,
#   implicit lazy loads crash with `MissingGreenlet`. Setting False keeps loaded
#   attributes readable in memory after commit (e.g. returning `user.id`).
AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


# ── 3. Per-Request Session Dependency ────────────────────────────────────────
async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    Yields one AsyncSession per HTTP request.

    Lifecycle:
        1. Request starts  -> Opens session from `AsyncSessionLocal`.
        2. Route runs      -> Executes `await db.execute(...)`, `db.add(...)`.
        3. Route succeeds  -> Automatically calls `await session.commit()`.
        4. Route errors    -> Automatically calls `await session.rollback()`.
        5. Request ends    -> `async with` returns the connection to the pool.
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


# ── 4. Database Connectivity Ping ────────────────────────────────────────────
async def check_db_connection() -> bool:
    """
    Runs a lightweight `SELECT 1` query against MySQL to confirm the database
    server is reachable and credentials are valid.
    """
    async with engine.connect() as conn:
        await conn.execute(text("SELECT 1"))
    return True
