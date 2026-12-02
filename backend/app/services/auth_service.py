"""
app/services/auth_service.py — Authentication & Registration Business Logic
===========================================================================
WHY THIS FILE EXISTS:
    Keeps all database queries, duplicate checks, password hashing, and approval
    gates out of `app/routers/auth.py`.

DESIGN NOTES:
    - Services call `await db.flush()` + `await db.refresh()` instead of
      `db.commit()` because `get_db()` automatically commits once at the end of
      a successful request (or rolls back if anything raises an exception).
    - Coordinator and Student registration/login share almost identical steps, so
      `_register_college_member` and `_login_college_member` avoid code duplication.
"""

from typing import TypeVar

from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token, hash_password, verify_password
from app.models.college import College
from app.models.coordinator import Coordinator
from app.models.enums import ApprovalStatus
from app.models.student import Student
from app.schemas.auth import LoginRequest, TokenResponse
from app.schemas.college import CollegeOut, CollegeRegisterRequest
from app.schemas.coordinator import CoordinatorOut, CoordinatorRegisterRequest
from app.schemas.student import StudentOut, StudentRegisterRequest

MemberModelT = TypeVar("MemberModelT", Coordinator, Student)


# ── Shared Internal Helpers ──────────────────────────────────────────────────

async def _get_active_college_by_code(db: AsyncSession, college_code: str) -> College:
    """Looks up an active college by its uppercase `code` or raises 404/403."""
    result = await db.execute(select(College).where(College.code == college_code))
    college = result.scalar_one_or_none()

    if not college:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"College with code '{college_code}' not found.",
        )

    if not college.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"College '{college.name}' is currently inactive and not accepting registrations.",
        )

    return college


async def _register_college_member(
    db: AsyncSession,
    model_cls: type[MemberModelT],
    data: CoordinatorRegisterRequest | StudentRegisterRequest,
    role_label: str,
) -> MemberModelT:
    """
    Shared registration flow for both Coordinators and Students:
      1. Verify the target college exists and is active.
      2. Ensure the email is not already registered in that role table.
      3. Insert the new record with `status = ApprovalStatus.PENDING`.
    """
    college = await _get_active_college_by_code(db, data.college_code)

    existing = await db.execute(select(model_cls).where(model_cls.email == data.email))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"{role_label} with email '{data.email}' already exists.",
        )

    member = model_cls(
        full_name=data.full_name,
        email=data.email,
        password_hash=hash_password(data.password),
        college_id=college.id,
        status=ApprovalStatus.PENDING,
    )
    db.add(member)
    await db.flush()
    await db.refresh(member)
    return member


async def _login_college_member(
    db: AsyncSession,
    model_cls: type[MemberModelT],
    data: LoginRequest,
    entity_type: str,
    approver_label: str,
) -> TokenResponse:
    """
    Shared login flow for Coordinators and Students:
      1. Verify email exists and bcrypt password matches.
      2. Verify parent college is still active.
      3. Verify account `status == APPROVED` before issuing a JWT.
    """
    result = await db.execute(select(model_cls).where(model_cls.email == data.email))
    member = result.scalar_one_or_none()

    if not member or not verify_password(data.password, member.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not member.college or not member.college.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your college account is currently deactivated.",
        )

    if member.status != ApprovalStatus.APPROVED:
        reason_suffix = f" Reason: {member.rejection_reason}" if member.rejection_reason else ""
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Login blocked: account status is '{member.status.value}'. "
                f"Approval by {approver_label} is required.{reason_suffix}"
            ),
        )

    token = create_access_token(
        subject=member.id,
        entity_type=entity_type,
        college_id=member.college_id,
    )
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        entity_type=entity_type,
        entity_id=member.id,
        college_id=member.college_id,
    )


# ── Public Service Functions Called by `routers/auth.py` ─────────────────────

async def register_college(db: AsyncSession, data: CollegeRegisterRequest) -> College:
    """Registers a new College tenant after checking name, code, and email uniqueness."""
    stmt = select(College).where(
        or_(
            College.name == data.name,
            College.code == data.code,
            College.email == data.email,
        )
    )
    existing = (await db.execute(stmt)).scalar_one_or_none()

    if existing:
        if existing.code == data.code:
            detail = f"College with code '{data.code}' already exists."
        elif existing.email == data.email:
            detail = f"College with email '{data.email}' already exists."
        else:
            detail = f"College with name '{data.name}' already exists."
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)

    college = College(
        name=data.name,
        code=data.code,
        email=data.email,
        password_hash=hash_password(data.password),
        location=data.location,
        description=data.description,
        is_active=True,
    )
    db.add(college)
    await db.flush()
    await db.refresh(college)
    return college


async def login_college(db: AsyncSession, data: LoginRequest) -> TokenResponse:
    """Authenticates a College Admin account and returns a Bearer JWT."""
    result = await db.execute(select(College).where(College.email == data.email))
    college = result.scalar_one_or_none()

    if not college or not verify_password(data.password, college.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not college.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="College account is deactivated.",
        )

    token = create_access_token(
        subject=college.id,
        entity_type="college",
        college_id=college.id,
    )
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        entity_type="college",
        entity_id=college.id,
        college_id=college.id,
    )


async def register_coordinator(
    db: AsyncSession, data: CoordinatorRegisterRequest
) -> Coordinator:
    """Self-registers a Coordinator under a College (starts as `pending`)."""
    return await _register_college_member(
        db=db,
        model_cls=Coordinator,
        data=data,
        role_label="Coordinator",
    )


async def login_coordinator(db: AsyncSession, data: LoginRequest) -> TokenResponse:
    """Logs in an approved Coordinator and returns a Bearer JWT."""
    return await _login_college_member(
        db=db,
        model_cls=Coordinator,
        data=data,
        entity_type="coordinator",
        approver_label="your college admin",
    )


async def register_student(
    db: AsyncSession, data: StudentRegisterRequest
) -> Student:
    """Self-registers a Student under a College (starts as `pending`)."""
    return await _register_college_member(
        db=db,
        model_cls=Student,
        data=data,
        role_label="Student",
    )


async def login_student(db: AsyncSession, data: LoginRequest) -> TokenResponse:
    """Logs in an approved Student and returns a Bearer JWT."""
    return await _login_college_member(
        db=db,
        model_cls=Student,
        data=data,
        entity_type="student",
        approver_label="a faculty coordinator",
    )


async def get_current_profile(db: AsyncSession, payload: dict) -> dict:
    """
    Resolves `/auth/me` for any authenticated entity (college, coordinator, or student).
    """
    entity_type = payload.get("type")
    try:
        entity_id = int(payload["sub"])
    except (KeyError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token subject.",
        ) from exc

    role_map = {
        "college": (College, CollegeOut),
        "coordinator": (Coordinator, CoordinatorOut),
        "student": (Student, StudentOut),
    }

    if entity_type not in role_map:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unknown entity type in token.",
        )

    model_cls, schema_cls = role_map[entity_type]
    entity = await db.get(model_cls, entity_id)
    if not entity:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Authenticated profile not found.",
        )

    return {
        "entity_type": entity_type,
        "profile": schema_cls.model_validate(entity),
    }
