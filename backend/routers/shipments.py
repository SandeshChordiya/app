from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List, Optional

from database import get_db
from models import Shipment, ShipmentItem, CustomerOrder, WorkflowEvent, User
from schemas import ShipmentCreate, ShipmentUpdate, ShipmentOut, ShipmentItemCreate, ShipmentItemOut
from core.deps import get_current_user, require_roles, log_activity, create_notification

router = APIRouter(prefix="/shipments", tags=["shipments"])


@router.get("", response_model=List[ShipmentOut])
async def list_shipments(
    status: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    org_id = current_user.org_id
    stmt = select(Shipment).where(Shipment.org_id == org_id).options(selectinload(Shipment.items)).order_by(Shipment.created_at.desc())
    if status:
        stmt = stmt.where(Shipment.status == status)
    result = await db.execute(stmt)
    shipments = result.scalars().all()
    return [_ship_to_dict(s) for s in shipments]


def _ship_to_dict(s):
    d = {c.name: getattr(s, c.name) for c in s.__table__.columns}
    d["items"] = [{"id": i.id, "shipment_id": i.shipment_id, "customer_order_id": i.customer_order_id, "style_id": i.style_id, "quantity": i.quantity, "cartons": i.cartons, "gross_weight_kg": float(i.gross_weight_kg) if i.gross_weight_kg else None, "cbm": float(i.cbm) if i.cbm else None, "style": None} for i in (s.items or [])]
    return d


@router.post("", response_model=ShipmentOut)
async def create_shipment(
    data: ShipmentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser")),
):
    org_id = current_user.org_id
    shipment = Shipment(org_id=org_id, created_by=current_user.id, **data.model_dump())
    db.add(shipment)
    await db.flush()
    event = WorkflowEvent(org_id=org_id, entity_type="shipment", entity_id=shipment.id, from_status=None, to_status="draft", triggered_by=current_user.id)
    db.add(event)
    await db.flush()
    await log_activity(db, current_user.id, "CREATE", "shipment", shipment.id, org_id=org_id, new_values={"shipment_number": shipment.shipment_number})
    # Re-query with items eager-loaded
    fresh = await db.execute(select(Shipment).where(Shipment.id == shipment.id).options(selectinload(Shipment.items)))
    shipment = fresh.scalar_one()
    return _ship_to_dict(shipment)


@router.get("/{shipment_id}", response_model=ShipmentOut)
async def get_shipment(shipment_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Shipment).where(Shipment.id == shipment_id, Shipment.org_id == current_user.org_id).options(selectinload(Shipment.items)))
    ship = result.scalar_one_or_none()
    if not ship:
        raise HTTPException(404, "Shipment not found")
    return _ship_to_dict(ship)


@router.put("/{shipment_id}", response_model=ShipmentOut)
async def update_shipment(
    shipment_id: int, data: ShipmentUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser")),
):
    result = await db.execute(select(Shipment).where(Shipment.id == shipment_id, Shipment.org_id == current_user.org_id).options(selectinload(Shipment.items)))
    ship = result.scalar_one_or_none()
    if not ship:
        raise HTTPException(404, "Not found")
    old_status = ship.status
    updates = data.model_dump(exclude_none=True)
    if "status" in updates and updates["status"] != old_status:
        event = WorkflowEvent(org_id=current_user.org_id, entity_type="shipment", entity_id=ship.id, from_status=old_status, to_status=updates["status"], triggered_by=current_user.id)
        db.add(event)
        if updates["status"] == "in_transit":
            await create_notification(db, org_id=current_user.org_id, title="Shipment Departed",
                message=f"Shipment {ship.shipment_number} is now in transit from {ship.origin_port or 'origin'} to {ship.destination_port or 'destination'}",
                type="info", entity_type="shipment", entity_id=ship.id)
        elif updates["status"] == "delivered":
            await create_notification(db, org_id=current_user.org_id, title="Shipment Delivered",
                message=f"Shipment {ship.shipment_number} has been delivered",
                type="success", entity_type="shipment", entity_id=ship.id)
            # Update customer orders shipped_qty
            for item in ship.items:
                co_res = await db.execute(select(CustomerOrder).where(CustomerOrder.id == item.customer_order_id))
                co = co_res.scalar_one_or_none()
                if co:
                    co.shipped_qty = min(co.ordered_qty, co.shipped_qty + item.quantity)
                    if co.shipped_qty >= co.ordered_qty:
                        co.status = "delivered"

    for k, v in updates.items():
        setattr(ship, k, v)
    await db.flush()
    await db.refresh(ship)
    return _ship_to_dict(ship)


@router.delete("/{shipment_id}")
async def delete_shipment(shipment_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin"))):
    result = await db.execute(select(Shipment).where(Shipment.id == shipment_id, Shipment.org_id == current_user.org_id))
    ship = result.scalar_one_or_none()
    if not ship:
        raise HTTPException(404, "Not found")
    await db.delete(ship)
    return {"message": "Deleted"}


@router.post("/{shipment_id}/items", response_model=ShipmentItemOut)
async def add_shipment_item(
    shipment_id: int, data: ShipmentItemCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser")),
):
    result = await db.execute(select(Shipment).where(Shipment.id == shipment_id, Shipment.org_id == current_user.org_id))
    if not result.scalar_one_or_none():
        raise HTTPException(404, "Shipment not found")
    item = ShipmentItem(org_id=current_user.org_id, shipment_id=shipment_id, **data.model_dump())
    db.add(item)
    await db.flush()
    await db.refresh(item)
    return {"id": item.id, "shipment_id": item.shipment_id, "customer_order_id": item.customer_order_id, "style_id": item.style_id, "quantity": item.quantity, "cartons": item.cartons, "gross_weight_kg": float(item.gross_weight_kg) if item.gross_weight_kg else None, "cbm": float(item.cbm) if item.cbm else None, "style": None}


@router.delete("/{shipment_id}/items/{item_id}")
async def remove_shipment_item(shipment_id: int, item_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin", "merchandiser"))):
    result = await db.execute(select(ShipmentItem).where(ShipmentItem.id == item_id, ShipmentItem.shipment_id == shipment_id, ShipmentItem.org_id == current_user.org_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "Item not found")
    await db.delete(item)
    return {"message": "Removed"}
