"""
app/core/security.py — Password Hashing & JWT Utilities
=======================================================
WHY THIS FILE EXISTS:
    All cryptographic work lives in one isolated module so routers and services
    never touch raw bcrypt bytes or JWT signing details directly.

TWO RESPONSIBILITIES:
    1. Passwords: Hash plain-text passwords with `bcrypt` before saving to MySQL,
       and verify login passwords against stored hashes.
    2. JWT Tokens: Create signed JSON Web Tokens on login, and decode/validate
       them on protected requests.

JWT PAYLOAD DESIGN:
    {
        "sub": "12",             # User/Entity primary key ID (stored as string per JWT spec)
        "type": "coordinator",   # Role: "college" | "coordinator" | "student"
        "college_id": 3,         # Tenant college ID (enforces multi-tenant isolation)
        "iat": 1754000000,       # Issued-at UTC timestamp
        "exp": 1754003600        # Expiration UTC timestamp
    }
"""

from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt
from fastapi import HTTPException, status

from app.config import settings


# ── 1. Password Hashing (bcrypt) ─────────────────────────────────────────────

def hash_password(plain_password: str) -> str:
    """
    Hashes a plain-text password using bcrypt with a random per-user salt.

    Why bcrypt?
        It is intentionally slow and salted, protecting stored passwords even
        if the database is ever leaked.
    """
    password_bytes = plain_password.encode("utf-8")
    salt = bcrypt.gensalt()
    hashed_bytes = bcrypt.hashpw(password_bytes, salt)
    return hashed_bytes.decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Checks whether `plain_password` matches the stored `hashed_password`.
    Returns True on match, False otherwise.
    """
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8"),
        )
    except ValueError:
        # Protects against malformed hashes in the database
        return False


# ── 2. JWT Creation & Verification (PyJWT) ───────────────────────────────────

def create_access_token(
    subject: str | int,
    entity_type: str,
    college_id: int,
    expires_delta: timedelta | None = None,
) -> str:
    """
    Creates a signed HS256 JWT access token for an authenticated entity.

    Args:
        subject: Database `id` of the College, Coordinator, or Student.
        entity_type: Role string ("college", "coordinator", or "student").
        college_id: Tenant `colleges.id` (for a College itself, this is its own `id`).
        expires_delta: Optional custom lifetime (defaults to `.env` setting).
    """
    now = datetime.now(timezone.utc)
    expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))

    payload: dict[str, Any] = {
        "sub": str(subject),
        "type": entity_type,
        "college_id": college_id,
        "iat": now,
        "exp": expire,
    }

    return jwt.encode(
        payload,
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )


def decode_access_token(token: str) -> dict[str, Any]:
    """
    Verifies the JWT signature and expiration, then returns the decoded payload.

    Raises:
        HTTPException(401): If the token is expired, altered, or missing claims.
    """
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or corrupted authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    if not payload.get("sub") or not payload.get("type"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token is missing required claims.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return payload
