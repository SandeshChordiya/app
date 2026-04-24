from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List, Optional
from datetime import datetime, timezone

from database import get_db
from models import FabricOrder, FabricReceipt, FabricInventory, WorkflowEvent, User
from schemas import FabricOrderCreate, FabricOrderUpdate, FabricOrderOut, FabricReceiptCreate, FabricReceiptOut
from core.deps import get_current_user, require_roles, log_activity, create_notification

router = APIRouter(prefix="/fabric-orders", tags=["fabric-orders"])


@router.get("", response_model=List[FabricOrderOut])
async def list_fabric_orders(
    status: Optional[str] = Query(None),
    fabric_id: Optional[int] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    org_id = current_user.org_id
    stmt = select(FabricOrder).where(FabricOrder.org_id == org_id).options(selectinload(FabricOrder.fabric)).order_by(FabricOrder.created_at.desc())
    if status:
        stmt = stmt.where(FabricOrder.status == status)
    if fabric_id:
        stmt = stmt.where(FabricOrder.fabric_id == fabric_id)
    result = await db.execute(stmt)
    orders = result.scalars().all()
    out = []
    for o in orders:
        d = {c.name: getattr(o, c.name) for c in o.__table__.columns}
        d["fabric"] = o.fabric
        out.append(d)
    return out


@router.post("", response_model=FabricOrderOut)
async def create_fabric_order(
    data: FabricOrderCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser")),
):
    org_id = current_user.org_id
    order = FabricOrder(org_id=org_id, created_by=current_user.id, **data.model_dump())
    db.add(order)
    # Log workflow event
    await db.flush()
    event = WorkflowEvent(org_id=org_id, entity_type="fabric_order", entity_id=order.id, from_status=None, to_status="pending", triggered_by=current_user.id)
    db.add(event)
    await db.flush()
    await db.refresh(order)
    # Re-query with eager-loaded fabric to avoid lazy-load issue
    fresh = await db.execute(select(FabricOrder).where(FabricOrder.id == order.id).options(selectinload(FabricOrder.fabric)))
    order = fresh.scalar_one()
    d = {c.name: getattr(order, c.name) for c in order.__table__.columns}
    d["fabric"] = order.fabric
    await log_activity(db, current_user.id, "CREATE", "fabric_order", order.id, org_id=org_id, new_values={"po_number": order.po_number, "ordered_qty": float(order.ordered_qty)})
    return d


@router.get("/{order_id}", response_model=FabricOrderOut)
async def get_fabric_order(order_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(FabricOrder).where(FabricOrder.id == order_id, FabricOrder.org_id == current_user.org_id).options(selectinload(FabricOrder.fabric), selectinload(FabricOrder.receipts)))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "Fabric order not found")
    return order


@router.put("/{order_id}", response_model=FabricOrderOut)
async def update_fabric_order(
    order_id: int, data: FabricOrderUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser")),
):
    result = await db.execute(select(FabricOrder).where(FabricOrder.id == order_id, FabricOrder.org_id == current_user.org_id))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "Fabric order not found")
    old_status = order.status
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(order, k, v)
    # Log workflow event if status changed
    if data.status and data.status != old_status:
        event = WorkflowEvent(org_id=current_user.org_id, entity_type="fabric_order", entity_id=order.id, from_status=old_status, to_status=data.status, triggered_by=current_user.id)
        db.add(event)
    await db.flush()
    await db.refresh(order)
    return order


@router.delete("/{order_id}")
async def delete_fabric_order(order_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin"))):
    result = await db.execute(select(FabricOrder).where(FabricOrder.id == order_id, FabricOrder.org_id == current_user.org_id))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "Fabric order not found")
    await db.delete(order)
    return {"message": "Deleted"}


# ─── Receipts (Goods In) ──────────────────────────────────────────────────────

@router.post("/{order_id}/receipts", response_model=FabricReceiptOut)
async def receive_fabric(
    order_id: int, data: FabricReceiptCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser")),
):
    org_id = current_user.org_id
    order_res = await db.execute(select(FabricOrder).where(FabricOrder.id == order_id, FabricOrder.org_id == org_id))
    order = order_res.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "Fabric order not found")

    receipt = FabricReceipt(org_id=org_id, fabric_id=order.fabric_id, received_by=current_user.id, **data.model_dump())
    db.add(receipt)

    # Update order received_qty
    order.received_qty = float(order.received_qty) + data.received_qty
    if order.received_qty >= float(order.ordered_qty):
        order.status = "received"
    else:
        order.status = "partial"

    # Update fabric inventory
    inv_res = await db.execute(select(FabricInventory).where(FabricInventory.fabric_id == order.fabric_id, FabricInventory.org_id == org_id))
    inv = inv_res.scalar_one_or_none()
    if inv:
        inv.total_received = float(inv.total_received) + data.received_qty
    else:
        inv = FabricInventory(org_id=org_id, fabric_id=order.fabric_id, total_received=data.received_qty)
        db.add(inv)

    await db.flush()
    await db.refresh(receipt)
    await log_activity(db, current_user.id, "CREATE", "fabric_receipt", receipt.id, org_id=org_id, new_values={"received_qty": data.received_qty})
    return receipt


@router.get("/{order_id}/receipts", response_model=List[FabricReceiptOut])
async def list_receipts(order_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(FabricReceipt).where(FabricReceipt.fabric_order_id == order_id, FabricReceipt.org_id == current_user.org_id))
    return result.scalars().all()
