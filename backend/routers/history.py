from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List, Optional
from datetime import datetime, timezone

from database import get_db
from models import ActivityHistory, User
from schemas import HistoryCreate, HistoryOut
from core.deps import get_current_user
from core.auth import _add_history

router = APIRouter(tags=["history"])


def _history_out(log: ActivityHistory) -> dict:
    """Serialize a log row — user is already eagerly loaded via selectinload."""
    user = log.user
    return {
        "id": log.id,
        "style_no": log.style_no,
        "order_id": log.order_id,
        "user_id": log.user_id,
        "action": log.action,
        "module": log.module,
        "meta": log.meta,
        "created_at": log.created_at,
        "user": {
            "id": user.id, "email": user.email, "name": user.name,
            "role": user.role, "is_active": user.is_active,
            "org_id": user.org_id, "created_at": user.created_at,
        } if user else None,
    }


@router.get("/styles/{style_no}/history", response_model=List[HistoryOut])
async def get_style_history(
    style_no: str,
    module: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    stmt = (
        select(ActivityHistory)
        .where(ActivityHistory.style_no == style_no)
        .options(selectinload(ActivityHistory.user))  # single JOIN — no N+1
        .order_by(ActivityHistory.created_at.desc())
        .limit(limit)
    )
    if module:
        stmt = stmt.where(ActivityHistory.module == module)

    result = await db.execute(stmt)
    return [_history_out(log) for log in result.scalars().all()]


@router.post("/styles/{style_no}/history", response_model=HistoryOut)
async def add_comment(
    style_no: str,
    data: HistoryCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _add_history(
        db, style_no=style_no, org_id=current_user.org_id,
        user_id=current_user.id, action=data.action,
        module=data.module, order_id=data.order_id, meta=data.meta,
    )
    return {
        "id": 0, "style_no": style_no, "order_id": data.order_id,
        "user_id": current_user.id, "action": data.action,
        "module": data.module, "meta": data.meta,
        "created_at": datetime.now(timezone.utc),
        "user": {
            "id": current_user.id, "email": current_user.email,
            "name": current_user.name, "role": current_user.role,
            "is_active": current_user.is_active, "org_id": current_user.org_id,
            "created_at": current_user.created_at,
        },
    }
