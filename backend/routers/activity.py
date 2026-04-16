from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List

from database import get_db
from models import ActivityLog, User
from schemas import ActivityLogOut
from core.deps import get_current_user, require_roles

router = APIRouter(tags=["activity"])


def _build_log_out(log: ActivityLog) -> dict:
    user = log.user
    return {
        "id": log.id,
        "style_id": log.style_id,
        "user_id": log.user_id,
        "action": log.action,
        "entity_type": log.entity_type,
        "entity_id": log.entity_id,
        "old_values": log.old_values,
        "new_values": log.new_values,
        "created_at": log.created_at,
        "user": {"id": user.id, "email": user.email, "name": user.name, "role": user.role, "is_active": user.is_active, "created_at": user.created_at} if user else None,
    }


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
        .options(selectinload(ActivityLog.user))
        .order_by(ActivityLog.created_at.desc())
        .limit(limit)
    )
    logs = result.scalars().all()
    return [_build_log_out(log) for log in logs]


@router.get("/activity", response_model=List[ActivityLogOut])
async def get_all_activity(
    limit: int = Query(100, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    result = await db.execute(
        select(ActivityLog)
        .options(selectinload(ActivityLog.user))
        .order_by(ActivityLog.created_at.desc())
        .limit(limit)
    )
    logs = result.scalars().all()
    return [_build_log_out(log) for log in logs]
