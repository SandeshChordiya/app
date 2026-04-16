from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from database import get_db
from models import Milestone, User
from schemas import MilestoneCreate, MilestoneUpdate, MilestoneOut
from core.deps import get_current_user, require_roles, log_activity

router = APIRouter(tags=["timeline"])


@router.get("/styles/{style_id}/milestones", response_model=List[MilestoneOut])
async def get_milestones(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(Milestone).where(Milestone.style_id == style_id).order_by(Milestone.due_date.asc().nulls_last()))
    return result.scalars().all()


@router.post("/styles/{style_id}/milestones", response_model=MilestoneOut)
async def create_milestone(
    style_id: int, data: MilestoneCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    m = Milestone(style_id=style_id, **data.model_dump())
    db.add(m)
    await db.flush()
    await db.refresh(m)
    await log_activity(db, current_user.id, "CREATE", "milestone", m.id, style_id, new_values={"name": m.name})
    return m


@router.put("/styles/{style_id}/milestones/{ms_id}", response_model=MilestoneOut)
async def update_milestone(
    style_id: int, ms_id: int, data: MilestoneUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    result = await db.execute(select(Milestone).where(Milestone.id == ms_id, Milestone.style_id == style_id))
    m = result.scalar_one_or_none()
    if not m:
        raise HTTPException(404, "Milestone not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(m, k, v)
    await db.flush()
    await db.refresh(m)
    await log_activity(db, current_user.id, "UPDATE", "milestone", m.id, style_id)
    return m


@router.delete("/styles/{style_id}/milestones/{ms_id}")
async def delete_milestone(
    style_id: int, ms_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    result = await db.execute(select(Milestone).where(Milestone.id == ms_id, Milestone.style_id == style_id))
    m = result.scalar_one_or_none()
    if not m:
        raise HTTPException(404, "Milestone not found")
    await db.delete(m)
    return {"message": "Deleted"}
