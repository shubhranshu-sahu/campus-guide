"""
app/routers/data_entries.py — Knowledge Base CRUD Endpoints (Step 5)
====================================================================
Permissions summary:
  - GET    /entries             -> Any authenticated & active/approved college member
  - GET    /entries/{entry_id}  -> Any authenticated & active/approved college member
  - POST   /entries             -> Approved Coordinators only (`created_by` auto-set)
  - PATCH  /entries/{entry_id}  -> Original Author Coordinator ONLY
  - DELETE /entries/{entry_id}  -> Original Author Coordinator ONLY
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import (
    get_current_college_member,
    get_current_coordinator,
)
from app.database import get_db
from app.models.college import College
from app.models.coordinator import Coordinator
from app.models.enums import EntryCategory
from app.models.student import Student
from app.schemas.data_entry import DataEntryCreate, DataEntryOut, DataEntryUpdate
from app.services import data_entry_service

router = APIRouter(prefix="/entries", tags=["Data Entries (Knowledge Base)"])


@router.get(
    "",
    response_model=list[DataEntryOut],
    summary="List campus knowledge entries for your college",
)
async def list_entries(
    member_ctx: Annotated[
        tuple[College | Coordinator | Student, int, str],
        Depends(get_current_college_member),
    ],
    db: Annotated[AsyncSession, Depends(get_db)],
    category: Annotated[EntryCategory | None, Query(description="Filter by category")] = None,
    mine_only: Annotated[bool, Query(description="If true and caller is a coordinator, return only your entries")] = False,
    search: Annotated[str | None, Query(description="Search title or content")] = None,
    include_expired: Annotated[bool, Query(description="Include past-expiry entries")] = True,
):
    """
    Returns entries scoped to the authenticated user's `college_id`, including
    author accountability (`created_by`, `author_name`, `author_email`).
    """
    entity, college_id, entity_type = member_ctx
    mine_id = entity.id if (mine_only and entity_type == "coordinator") else None

    return await data_entry_service.list_entries(
        db=db,
        college_id=college_id,
        category=category,
        mine_coordinator_id=mine_id,
        search=search,
        include_expired=include_expired,
    )


@router.get(
    "/{entry_id}",
    response_model=DataEntryOut,
    summary="Get a single campus knowledge entry by ID",
)
async def get_entry(
    entry_id: int,
    member_ctx: Annotated[
        tuple[College | Coordinator | Student, int, str],
        Depends(get_current_college_member),
    ],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Returns full details and author metadata for one entry in the user's college."""
    _, college_id, _ = member_ctx
    return await data_entry_service.get_entry_detail(
        db=db,
        entry_id=entry_id,
        college_id=college_id,
    )


@router.post(
    "",
    response_model=DataEntryOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new campus knowledge entry",
)
async def create_entry(
    data: DataEntryCreate,
    current_coordinator: Annotated[Coordinator, Depends(get_current_coordinator)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Publishes a new notice/event/announcement under the coordinator's college."""
    return await data_entry_service.create_entry(
        db=db,
        coordinator=current_coordinator,
        data=data,
    )


@router.patch(
    "/{entry_id}",
    response_model=DataEntryOut,
    summary="Update a data entry (Author only)",
)
async def update_entry(
    entry_id: int,
    data: DataEntryUpdate,
    current_coordinator: Annotated[Coordinator, Depends(get_current_coordinator)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Updates an entry. Rejects with 403 if caller is not the original author."""
    return await data_entry_service.update_entry(
        db=db,
        coordinator=current_coordinator,
        entry_id=entry_id,
        data=data,
    )


@router.delete(
    "/{entry_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a data entry (Author only)",
)
async def delete_entry(
    entry_id: int,
    current_coordinator: Annotated[Coordinator, Depends(get_current_coordinator)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Deletes an entry. Rejects with 403 if caller is not the original author."""
    await data_entry_service.delete_entry(
        db=db,
        coordinator=current_coordinator,
        entry_id=entry_id,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
