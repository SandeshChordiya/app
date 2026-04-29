from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from database import get_db
from models import ProductionTracking, Order, User
from schemas import TrackingUpdate, TrackingOut
from core.deps import get_current_user, require_roles
from core.auth import _add_history

router = APIRouter(tags=["production"])

PROD_EDITORS = ("admin", "production", "merchandiser")


@router.get("/orders/{order_id}/tracking", response_model=List[TrackingOut])
async def get_tracking(order_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(ProductionTracking)
        .where(ProductionTracking.order_id == order_id, ProductionTracking.org_id == current_user.org_id)
        .order_by(ProductionTracking.stage_order)
    )
    return result.scalars().all()


@router.put("/tracking/{tracking_id}", response_model=TrackingOut)
async def update_stage(
    tracking_id: int, data: TrackingUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*PROD_EDITORS)),
):
    result = await db.execute(
        select(ProductionTracking).where(ProductionTracking.id == tracking_id, ProductionTracking.org_id == current_user.org_id)
    )
    stage = result.scalar_one_or_none()
    if not stage:
        raise HTTPException(404, "Stage not found")
    old_status = stage.status
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(stage, k, v)
    stage.updated_by = current_user.id
    await db.flush()
    await db.refresh(stage)
    order_res = await db.execute(select(Order).where(Order.id == stage.order_id))
    order = order_res.scalar_one_or_none()
    if order:
        await _add_history(
            db, style_no=order.style_no, org_id=current_user.org_id, user_id=current_user.id,
            action=f"{stage.stage_name}: {old_status} → {stage.status}",
            module="production", order_id=stage.order_id,
            meta={"stage": stage.stage_name, "old": old_status, "new": stage.status},
        )
    return stage
