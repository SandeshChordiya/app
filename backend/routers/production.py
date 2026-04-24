from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List, Optional

from database import get_db
from models import ProductionOrder, WorkflowEvent, User
from schemas import ProductionOrderCreate, ProductionOrderUpdate, ProductionOrderOut
from core.deps import get_current_user, require_roles, log_activity, create_notification

router = APIRouter(prefix="/production", tags=["production"])

VALID_TRANSITIONS = {
    "planned": ["cutting", "cancelled"],
    "cutting": ["sewing", "planned"],
    "sewing": ["finishing", "cutting"],
    "finishing": ["qc", "sewing"],
    "qc": ["completed", "finishing"],
    "completed": [],
    "cancelled": [],
}


@router.get("", response_model=List[ProductionOrderOut])
async def list_production_orders(
    status: Optional[str] = Query(None),
    style_id: Optional[int] = Query(None),
    q: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    org_id = current_user.org_id
    stmt = select(ProductionOrder).where(ProductionOrder.org_id == org_id).options(selectinload(ProductionOrder.style)).order_by(ProductionOrder.created_at.desc())
    if status:
        stmt = stmt.where(ProductionOrder.status == status)
    if style_id:
        stmt = stmt.where(ProductionOrder.style_id == style_id)
    if q:
        stmt = stmt.where(ProductionOrder.order_number.ilike(f"%{q}%"))
    result = await db.execute(stmt)
    orders = result.scalars().all()
    out = []
    for o in orders:
        d = {c.name: getattr(o, c.name) for c in o.__table__.columns}
        d["style"] = o.style
        out.append(d)
    return out


@router.post("", response_model=ProductionOrderOut)
async def create_production_order(
    data: ProductionOrderCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser")),
):
    org_id = current_user.org_id
    order = ProductionOrder(org_id=org_id, created_by=current_user.id, **data.model_dump())
    db.add(order)
    await db.flush()
    event = WorkflowEvent(org_id=org_id, entity_type="production_order", entity_id=order.id, from_status=None, to_status="planned", triggered_by=current_user.id)
    db.add(event)
    await db.flush()
    await db.refresh(order)
    await log_activity(db, current_user.id, "CREATE", "production_order", order.id, org_id=org_id, new_values={"order_number": order.order_number, "planned_qty": order.planned_qty})
    return {"id": order.id, "org_id": order.org_id, "style_id": order.style_id, "order_number": order.order_number, "planned_qty": order.planned_qty, "cut_qty": order.cut_qty, "sewing_qty": order.sewing_qty, "finished_qty": order.finished_qty, "rejected_qty": order.rejected_qty, "yield_ratio": order.yield_ratio, "fabric_required": order.fabric_required, "fabric_consumed": order.fabric_consumed, "status": order.status, "start_date": order.start_date, "end_date": order.end_date, "notes": order.notes, "created_at": order.created_at, "updated_at": order.updated_at, "style": None}


@router.get("/{order_id}", response_model=ProductionOrderOut)
async def get_production_order(order_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(ProductionOrder).where(ProductionOrder.id == order_id, ProductionOrder.org_id == current_user.org_id).options(selectinload(ProductionOrder.style)))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "Production order not found")
    d = {c.name: getattr(order, c.name) for c in order.__table__.columns}
    d["style"] = order.style
    return d


@router.put("/{order_id}", response_model=ProductionOrderOut)
async def update_production_order(
    order_id: int, data: ProductionOrderUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser")),
):
    result = await db.execute(select(ProductionOrder).where(ProductionOrder.id == order_id, ProductionOrder.org_id == current_user.org_id).options(selectinload(ProductionOrder.style)))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "Production order not found")

    old_status = order.status
    updates = data.model_dump(exclude_none=True)

    if "status" in updates and updates["status"] != old_status:
        new_status = updates["status"]
        if new_status not in VALID_TRANSITIONS.get(old_status, []):
            raise HTTPException(400, f"Invalid transition: {old_status} → {new_status}")
        event = WorkflowEvent(org_id=current_user.org_id, entity_type="production_order", entity_id=order.id, from_status=old_status, to_status=new_status, triggered_by=current_user.id)
        db.add(event)

        # Notify on completion
        if new_status == "completed":
            cutting_loss = ((order.cut_qty - order.finished_qty) / max(order.cut_qty, 1)) * 100
            if cutting_loss > 10:
                await create_notification(db, org_id=current_user.org_id, title="High Cutting Loss",
                    message=f"Production order {order.order_number} completed with {cutting_loss:.1f}% cutting loss",
                    type="warning", entity_type="production_order", entity_id=order.id)

    for k, v in updates.items():
        setattr(order, k, v)

    await db.flush()
    await db.refresh(order)
    d = {c.name: getattr(order, c.name) for c in order.__table__.columns}
    d["style"] = order.style
    return d


@router.delete("/{order_id}")
async def delete_production_order(order_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin"))):
    result = await db.execute(select(ProductionOrder).where(ProductionOrder.id == order_id, ProductionOrder.org_id == current_user.org_id))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "Not found")
    await db.delete(order)
    return {"message": "Deleted"}


@router.get("/{order_id}/workflow-events")
async def get_workflow_events(order_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(WorkflowEvent).where(WorkflowEvent.entity_type == "production_order", WorkflowEvent.entity_id == order_id, WorkflowEvent.org_id == current_user.org_id).order_by(WorkflowEvent.created_at)
    )
    events = result.scalars().all()
    return [{"id": e.id, "from_status": e.from_status, "to_status": e.to_status, "notes": e.notes, "triggered_by": e.triggered_by, "created_at": e.created_at} for e in events]
