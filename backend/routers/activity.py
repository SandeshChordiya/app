from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional

from database import get_db
from models import ActivityLog, User
from schemas import ActivityLogOut
from core.deps import get_current_user, require_roles

router = APIRouter(tags=["activity"])


@router.get("/styles/{style_id}/activity", response_model=List[ActivityLogOut])
async def get_style_activity(
    style_id: int,
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    result = await db.execute(
        select(ActivityLog)
        .where(ActivityLog.style_id == style_id)
        .order_by(ActivityLog.created_at.desc())
        .limit(limit)
    )
    logs = result.scalars().all()
    out = []
    for log in logs:
        ur = await db.execute(select(User).where(User.id == log.user_id))
        log.user = ur.scalar_one_or_none()
        out.append(log)
    return out


@router.get("/activity", response_model=List[ActivityLogOut])
async def get_all_activity(
    limit: int = Query(100, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    result = await db.execute(
        select(ActivityLog)
        .order_by(ActivityLog.created_at.desc())
        .limit(limit)
    )
    logs = result.scalars().all()
    out = []
    for log in logs:
        ur = await db.execute(select(User).where(User.id == log.user_id))
        log.user = ur.scalar_one_or_none()
        out.append(log)
    return out
