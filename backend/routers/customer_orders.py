from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List, Optional

from database import get_db
from models import CustomerOrder, WorkflowEvent, User
from schemas import CustomerOrderCreate, CustomerOrderUpdate, CustomerOrderOut
from core.deps import get_current_user, require_roles, log_activity, create_notification

router = APIRouter(prefix="/customer-orders", tags=["customer-orders"])


@router.get("", response_model=List[CustomerOrderOut])
async def list_customer_orders(
    status: Optional[str] = Query(None),
    customer: Optional[str] = Query(None),
    style_id: Optional[int] = Query(None),
    q: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    org_id = current_user.org_id
    stmt = select(CustomerOrder).where(CustomerOrder.org_id == org_id).options(selectinload(CustomerOrder.style)).order_by(CustomerOrder.created_at.desc())
    if status:
        stmt = stmt.where(CustomerOrder.status == status)
    if customer:
        stmt = stmt.where(CustomerOrder.customer_name.ilike(f"%{customer}%"))
    if style_id:
        stmt = stmt.where(CustomerOrder.style_id == style_id)
    if q:
        from sqlalchemy import or_
        stmt = stmt.where(or_(CustomerOrder.order_number.ilike(f"%{q}%"), CustomerOrder.customer_name.ilike(f"%{q}%")))
    result = await db.execute(stmt)
    orders = result.scalars().all()
    return [_order_to_dict(o) for o in orders]


def _order_to_dict(o):
    d = {c.name: getattr(o, c.name) for c in o.__table__.columns}
    d["style"] = o.style
    return d


@router.post("", response_model=CustomerOrderOut)
async def create_customer_order(
    data: CustomerOrderCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser")),
):
    org_id = current_user.org_id
    order = CustomerOrder(org_id=org_id, created_by=current_user.id, **data.model_dump())
    db.add(order)
    await db.flush()
    event = WorkflowEvent(org_id=org_id, entity_type="customer_order", entity_id=order.id, from_status=None, to_status="new", triggered_by=current_user.id)
    db.add(event)
    await db.flush()
    result = await db.execute(select(CustomerOrder).where(CustomerOrder.id == order.id).options(selectinload(CustomerOrder.style)))
    order = result.scalar_one()
    await log_activity(db, current_user.id, "CREATE", "customer_order", order.id, org_id=org_id, new_values={"order_number": order.order_number, "customer": order.customer_name})
    return _order_to_dict(order)


@router.get("/{order_id}", response_model=CustomerOrderOut)
async def get_customer_order(order_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(CustomerOrder).where(CustomerOrder.id == order_id, CustomerOrder.org_id == current_user.org_id).options(selectinload(CustomerOrder.style)))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "Customer order not found")
    return _order_to_dict(order)


@router.put("/{order_id}", response_model=CustomerOrderOut)
async def update_customer_order(
    order_id: int, data: CustomerOrderUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser")),
):
    result = await db.execute(select(CustomerOrder).where(CustomerOrder.id == order_id, CustomerOrder.org_id == current_user.org_id).options(selectinload(CustomerOrder.style)))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "Not found")

    old_status = order.status
    updates = data.model_dump(exclude_none=True)

    if "status" in updates and updates["status"] != old_status:
        event = WorkflowEvent(org_id=current_user.org_id, entity_type="customer_order", entity_id=order.id, from_status=old_status, to_status=updates["status"], triggered_by=current_user.id)
        db.add(event)

    for k, v in updates.items():
        setattr(order, k, v)
    await db.flush()
    await db.refresh(order)
    return _order_to_dict(order)


@router.delete("/{order_id}")
async def delete_customer_order(order_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin"))):
    result = await db.execute(select(CustomerOrder).where(CustomerOrder.id == order_id, CustomerOrder.org_id == current_user.org_id))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "Not found")
    await db.delete(order)
    return {"message": "Deleted"}
