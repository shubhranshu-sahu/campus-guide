"""
app/routers/auth.py — Authentication HTTP Endpoints (Step 3)
==============================================================
Thin HTTP layer:
  - Maps URL paths & HTTP methods
  - Validates JSON request bodies using Pydantic schemas
  - Injects the async DB session via `Depends(get_db)`
  - Delegates all actual logic to `app/services/auth_service.py`
"""

from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_token_payload
from app.database import get_db
from app.schemas.auth import LoginRequest, TokenResponse
from app.schemas.college import CollegeOut, CollegeRegisterRequest
from app.schemas.coordinator import CoordinatorOut, CoordinatorRegisterRequest
from app.schemas.student import StudentOut, StudentRegisterRequest
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


# ── College Auth ─────────────────────────────────────────────────────────────

@router.post(
    "/college/register",
    response_model=CollegeOut,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new College institution",
)
async def register_college(
    data: CollegeRegisterRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Creates a new College tenant and its admin credentials."""
    return await auth_service.register_college(db, data)


@router.post(
    "/college/login",
    response_model=TokenResponse,
    summary="Log in as College Admin",
)
async def login_college(
    data: LoginRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Verifies College credentials and returns a Bearer JWT."""
    return await auth_service.login_college(db, data)


# ── Coordinator Auth ─────────────────────────────────────────────────────────

@router.post(
    "/coordinator/register",
    response_model=CoordinatorOut,
    status_code=status.HTTP_201_CREATED,
    summary="Register a Coordinator under a College code",
)
async def register_coordinator(
    data: CoordinatorRegisterRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Creates a Coordinator account in `pending` state awaiting College approval."""
    return await auth_service.register_coordinator(db, data)


@router.post(
    "/coordinator/login",
    response_model=TokenResponse,
    summary="Log in as Faculty Coordinator",
)
async def login_coordinator(
    data: LoginRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Verifies Coordinator credentials and returns a Bearer JWT (only if `approved`)."""
    return await auth_service.login_coordinator(db, data)


# ── Student Auth ─────────────────────────────────────────────────────────────

@router.post(
    "/student/register",
    response_model=StudentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Register a Student under a College code",
)
async def register_student(
    data: StudentRegisterRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Creates a Student account in `pending` state awaiting Coordinator approval."""
    return await auth_service.register_student(db, data)


@router.post(
    "/student/login",
    response_model=TokenResponse,
    summary="Log in as Student",
)
async def login_student(
    data: LoginRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Verifies Student credentials and returns a Bearer JWT (only if `approved`)."""
    return await auth_service.login_student(db, data)


# ── Shared Profile Lookup ────────────────────────────────────────────────────

@router.get(
    "/me",
    summary="Get profile of currently authenticated user",
)
async def get_me(
    payload: Annotated[dict, Depends(get_token_payload)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Works with any valid JWT (College, Coordinator, or Student)."""
    return await auth_service.get_current_profile(db, payload)
