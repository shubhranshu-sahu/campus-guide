"""
app/services/data_entry_service.py — Campus Knowledge Base Business Logic (Step 5)
==================================================================================
Enforces strict multi-tenant isolation AND author-level ownership:
  - READ (list / detail): Any active/approved member of the SAME `college_id`.
  - CREATE: Any approved Coordinator of that college (`created_by = coordinator.id`).
  - UPDATE / DELETE: ONLY the exact Coordinator who created the entry
    (`entry.created_by == coordinator.id` AND `entry.college_id == coordinator.college_id`).

ACCOUNTABILITY & PART 2 AI HOOKS:
  - Every query eager-loads `DataEntry.coordinator` via `selectinload(...)` so
    `author_name` and `author_email` are always returned alongside `created_by`.
  - Creating or updating leaves `is_vectorized = False` so Part 2 (`ai-service/`)
    can index/re-index entries into Qdrant with author + college metadata.
"""

from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.coordinator import Coordinator
from app.models.data_entry import DataEntry
from app.models.enums import EntryCategory
from app.schemas.data_entry import DataEntryCreate, DataEntryOut, DataEntryUpdate


def serialize_entry(entry: DataEntry) -> DataEntryOut:
    """
    Converts a `DataEntry` ORM row (with `coordinator` preloaded) into
    `DataEntryOut` including `author_name` and `author_email`.
    """
    author = entry.coordinator
    return DataEntryOut(
        id=entry.id,
        title=entry.title,
        content=entry.content,
        category=entry.category,
        tags=entry.tags,
        expiry_date=entry.expiry_date,
        attachment_url=entry.attachment_url,
        college_id=entry.college_id,
        created_by=entry.created_by,
        author_name=author.full_name if author else None,
        author_email=author.email if author else None,
        is_vectorized=entry.is_vectorized,
        vector_point_id=entry.vector_point_id,
        created_at=entry.created_at,
        updated_at=entry.updated_at,
    )


async def _get_entry_with_author(db: AsyncSession, entry_id: int) -> DataEntry:
    """Loads one DataEntry with its author coordinator, or raises 404."""
    stmt = (
        select(DataEntry)
        .options(selectinload(DataEntry.coordinator))
        .where(DataEntry.id == entry_id)
    )
    entry = (await db.execute(stmt)).scalar_one_or_none()

    if not entry:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Data entry with ID {entry_id} not found.",
        )
    return entry


async def _get_modifiable_entry(
    db: AsyncSession,
    entry_id: int,
    coordinator: Coordinator,
) -> DataEntry:
    """
    Fetches an entry and enforces BOTH tenant ownership and author ownership:
      1. Entry must belong to the coordinator's college.
      2. Entry must have been created by THIS coordinator (`created_by == coordinator.id`).
    """
    entry = await _get_entry_with_author(db, entry_id)

    if entry.college_id != coordinator.college_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You cannot access entries from another college.",
        )

    if entry.created_by != coordinator.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Only the author who created this entry can edit or delete it.",
        )

    return entry


async def list_entries(
    db: AsyncSession,
    college_id: int,
    category: EntryCategory | None = None,
    mine_coordinator_id: int | None = None,
    search: str | None = None,
    include_expired: bool = True,
) -> list[DataEntryOut]:
    """
    Lists knowledge entries scoped strictly to `college_id`, newest first.
    Supports optional filtering by category, author (`mine_coordinator_id`),
    search text, and expiration status.
    """
    stmt = (
        select(DataEntry)
        .options(selectinload(DataEntry.coordinator))
        .where(DataEntry.college_id == college_id)
    )

    if category is not None:
        stmt = stmt.where(DataEntry.category == category)

    if mine_coordinator_id is not None:
        stmt = stmt.where(DataEntry.created_by == mine_coordinator_id)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(DataEntry.title.ilike(pattern), DataEntry.content.ilike(pattern))
        )

    if not include_expired:
        now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
        stmt = stmt.where(
            or_(DataEntry.expiry_date.is_(None), DataEntry.expiry_date >= now_naive)
        )

    stmt = stmt.order_by(DataEntry.created_at.desc(), DataEntry.id.desc())
    entries = (await db.execute(stmt)).scalars().all()
    return [serialize_entry(entry) for entry in entries]


async def get_entry_detail(
    db: AsyncSession,
    entry_id: int,
    college_id: int,
) -> DataEntryOut:
    """Fetches a single entry if it belongs to `college_id`."""
    entry = await _get_entry_with_author(db, entry_id)

    if entry.college_id != college_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: This entry belongs to another college.",
        )

    return serialize_entry(entry)


async def create_entry(
    db: AsyncSession,
    coordinator: Coordinator,
    data: DataEntryCreate,
) -> DataEntryOut:
    """
    Creates a new DataEntry authored by `coordinator` under their college.
    """
    entry = DataEntry(
        title=data.title,
        content=data.content,
        category=data.category,
        tags=data.tags,
        expiry_date=data.expiry_date,
        attachment_url=data.attachment_url,
        college_id=coordinator.college_id,
        created_by=coordinator.id,
        is_vectorized=False,
        vector_point_id=None,
    )
    db.add(entry)
    await db.flush()

    # Re-fetch with author relationship loaded cleanly for serialization
    loaded_entry = await _get_entry_with_author(db, entry.id)

    # Part 2 (ai-service): Trigger async embedding & Qdrant upsert with
    # `college_id`, `created_by`, and `author_name` metadata here.
    return serialize_entry(loaded_entry)


async def update_entry(
    db: AsyncSession,
    coordinator: Coordinator,
    entry_id: int,
    data: DataEntryUpdate,
) -> DataEntryOut:
    """
    Updates an existing DataEntry ONLY if `coordinator` is the original author.
    Resets `is_vectorized = False` so Part 2 re-indexes the updated text.
    """
    entry = await _get_modifiable_entry(db, entry_id, coordinator)

    updates = data.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(entry, field, value)

    if updates:
        # Mark for re-embedding in Part 2 whenever content/metadata changes
        entry.is_vectorized = False

    await db.flush()
    await db.refresh(entry)
    loaded_entry = await _get_entry_with_author(db, entry.id)

    # Part 2 (ai-service): Trigger Qdrant vector update here.
    return serialize_entry(loaded_entry)


async def delete_entry(
    db: AsyncSession,
    coordinator: Coordinator,
    entry_id: int,
) -> None:
    """
    Deletes a DataEntry ONLY if `coordinator` is the original author.
    """
    entry = await _get_modifiable_entry(db, entry_id, coordinator)

    # Part 2 (ai-service): Delete corresponding vector points from Qdrant here.
    await db.delete(entry)
    await db.flush()
