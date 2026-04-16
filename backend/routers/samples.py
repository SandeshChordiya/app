from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from database import get_db
from models import Sample, User
from schemas import SampleCreate, SampleUpdate, SampleOut
from core.deps import get_current_user, require_roles, log_activity

router = APIRouter(tags=["samples"])


@router.get("/styles/{style_id}/samples", response_model=List[SampleOut])
async def get_samples(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(Sample).where(Sample.style_id == style_id).order_by(Sample.created_at))
    return result.scalars().all()


@router.post("/styles/{style_id}/samples", response_model=SampleOut)
async def create_sample(
    style_id: int, data: SampleCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    sample = Sample(style_id=style_id, created_by=current_user.id, **data.model_dump())
    db.add(sample)
    await db.flush()
    await db.refresh(sample)
    await log_activity(db, current_user.id, "CREATE", "sample", sample.id, style_id, new_values={"stage": sample.stage, "status": sample.status})
    return sample


@router.put("/styles/{style_id}/samples/{sample_id}", response_model=SampleOut)
async def update_sample(
    style_id: int, sample_id: int, data: SampleUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    result = await db.execute(select(Sample).where(Sample.id == sample_id, Sample.style_id == style_id))
    sample = result.scalar_one_or_none()
    if not sample:
        raise HTTPException(404, "Sample not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(sample, k, v)
    await db.flush()
    await db.refresh(sample)
    await log_activity(db, current_user.id, "UPDATE", "sample", sample.id, style_id)
    return sample


@router.delete("/styles/{style_id}/samples/{sample_id}")
async def delete_sample(
    style_id: int, sample_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    result = await db.execute(select(Sample).where(Sample.id == sample_id, Sample.style_id == style_id))
    sample = result.scalar_one_or_none()
    if not sample:
        raise HTTPException(404, "Sample not found")
    await log_activity(db, current_user.id, "DELETE", "sample", sample.id, style_id)
    await db.delete(sample)
    return {"message": "Deleted"}
