"""
app/core/dependencies.py — FastAPI Authentication & Role Guards
=================================================================
WHY THIS FILE EXISTS:
    Instead of decoding JWT headers and checking user permissions inside every
    route function, FastAPI lets us declare reusable `Depends(...)` guards.

    When a route declares:
        current_college: College = Depends(get_current_college)
    FastAPI automatically:
        1. Extracts `Authorization: Bearer <token>` from the HTTP header.
        2. Decodes and verifies the JWT signature and expiry.
        3. Confirms the token's `type` matches the required role.
        4. Loads the latest user record from MySQL (so if an admin just
           revoked/rejected them, their existing JWT stops working immediately!).
        5. Rejects the request with 401/403/404 if anything fails.
"""

from typing import Annotated, TypeVar

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import decode_access_token
from app.database import get_db
from app.models.college import College
from app.models.coordinator import Coordinator
from app.models.enums import ApprovalStatus
from app.models.student import Student

ModelT = TypeVar("ModelT", College, Coordinator, Student)

# Automatically reads `Authorization: Bearer <token>` and enables the "Authorize" lock button in Swagger (/docs)
bearer_scheme = HTTPBearer(auto_error=True)


async def get_token_payload(
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer_scheme)],
) -> dict:
    """Extracts and decodes the Bearer JWT from the incoming request."""
    return decode_access_token(credentials.credentials)


async def _load_authenticated_entity(
    payload: dict,
    db: AsyncSession,
    expected_type: str,
    model_cls: type[ModelT],
    role_label: str,
) -> ModelT:
    """
    Shared helper used by all three role guards to verify role claim,
    parse entity ID, and fetch the fresh ORM row from MySQL.
    """
    if payload.get("type") != expected_type:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access forbidden: {role_label} credentials required.",
        )

    try:
        entity_id = int(payload["sub"])
    except (KeyError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token subject.",
        ) from exc

    result = await db.execute(select(model_cls).where(model_cls.id == entity_id))
    entity = result.scalar_one_or_none()

    if not entity:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"{role_label} account not found.",
        )

    return entity


async def get_current_college(
    payload: Annotated[dict, Depends(get_token_payload)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> College:
    """Guard for College Admin endpoints (`type == 'college'`, `is_active == True`)."""
    college = await _load_authenticated_entity(
        payload=payload,
        db=db,
        expected_type="college",
        model_cls=College,
        role_label="College",
    )

    if not college.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="College account is deactivated.",
        )

    return college


async def get_current_coordinator(
    payload: Annotated[dict, Depends(get_token_payload)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Coordinator:
    """
    Guard for Coordinator endpoints.
    Checks role, active parent college, and `status == 'approved'`.
    """
    coordinator = await _load_authenticated_entity(
        payload=payload,
        db=db,
        expected_type="coordinator",
        model_cls=Coordinator,
        role_label="Coordinator",
    )

    if not coordinator.college or not coordinator.college.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Parent college account is currently deactivated.",
        )

    if coordinator.status != ApprovalStatus.APPROVED:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access forbidden: Coordinator status is '{coordinator.status.value}'. Approval required.",
        )

    return coordinator


async def get_current_student(
    payload: Annotated[dict, Depends(get_token_payload)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Student:
    """
    Guard for Student endpoints.
    Checks role, active parent college, and `status == 'approved'`.
    """
    student = await _load_authenticated_entity(
        payload=payload,
        db=db,
        expected_type="student",
        model_cls=Student,
        role_label="Student",
    )

    if not student.college or not student.college.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Parent college account is currently deactivated.",
        )

    if student.status != ApprovalStatus.APPROVED:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access forbidden: Student status is '{student.status.value}'. Admission approval required.",
        )

    return student


async def get_current_college_member(
    payload: Annotated[dict, Depends(get_token_payload)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> tuple[College | Coordinator | Student, int, str]:
    """
    Shared guard for read endpoints accessible to ANY active/approved user of a
    college (College Admin, Coordinator, or Student).

    Returns:
        `(entity, college_id, entity_type)` where `college_id` comes strictly from
        the verified database record for tenant isolation.
    """
    entity_type = payload.get("type")

    if entity_type == "college":
        college = await get_current_college(payload=payload, db=db)
        return college, college.id, "college"
    if entity_type == "coordinator":
        coordinator = await get_current_coordinator(payload=payload, db=db)
        return coordinator, coordinator.college_id, "coordinator"
    if entity_type == "student":
        student = await get_current_student(payload=payload, db=db)
        return student, student.college_id, "student"

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Access forbidden: Valid college member credentials required.",
    )
