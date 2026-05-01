"""Production stage tracking — auto-updates WIP inventory when stages change."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from database import get_db
from models import ProductionTracking, Order, InventoryWIP, StockMovement, User
from schemas import TrackingUpdate, TrackingOut
from core.deps import get_current_user, require_roles
from core.auth import _add_history

router = APIRouter(tags=["production"])

PROD_EDITORS = ("admin", "production", "merchandiser")

# Map production stage names → WIP inventory stage labels
STAGE_TO_WIP = {
    "1st Fit": "cut", "2nd Fit": "cut", "PP Sample": "sewn",
    "Inline Inspection": "sewn", "Final Inspection": "finished", "TOP Approval": "finished",
}


async def _auto_update_wip(db: AsyncSession, order: Order, stage_name: str, new_status: str, org_id: int) -> None:
    """Auto-create/update WIP inventory record when a key production stage is approved/completed."""
    wip_stage = STAGE_TO_WIP.get(stage_name)
    if not wip_stage or new_status not in ("approved", "completed"):
        return

    existing = await db.execute(
        select(InventoryWIP).where(
            InventoryWIP.order_id == order.id,
            InventoryWIP.org_id == org_id,
            InventoryWIP.stage == wip_stage,
        )
    )
    wip = existing.scalar_one_or_none()
    if not wip:
        wip = InventoryWIP(
            org_id=org_id, style_no=order.style_no,
            order_id=order.id, stage=wip_stage, quantity=order.quantity,
        )
        db.add(wip)
        db.add(StockMovement(
            org_id=org_id, style_no=order.style_no,
            inventory_type="wip", movement_type="production",
            quantity=order.quantity, reference_no=order.order_id,
        ))
        await db.flush()


@router.get("/orders/{order_id}/tracking", response_model=List[TrackingOut])
async def get_tracking(
    order_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(ProductionTracking)
        .where(ProductionTracking.order_id == order_id, ProductionTracking.org_id == current_user.org_id)
        .order_by(ProductionTracking.stage_order)
    )
    return result.scalars().all()


@router.put("/tracking/{tracking_id}", response_model=TrackingOut)
async def update_stage(
    tracking_id: int,
    data: TrackingUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*PROD_EDITORS)),
):
    result = await db.execute(
        select(ProductionTracking).where(
            ProductionTracking.id == tracking_id,
            ProductionTracking.org_id == current_user.org_id,
        )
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
        # Auto-update WIP inventory when key stages are completed
        await _auto_update_wip(db, order, stage.stage_name, stage.status, current_user.org_id)

    return stage
