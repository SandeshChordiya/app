from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from typing import List, Optional

from database import get_db
from models import Order, ProductionTracking, StageTemplate, StyleMaster, User
from schemas import OrderCreate, OrderUpdate, OrderOut
from core.deps import get_current_user, require_roles
from core.auth import _add_history

router = APIRouter(prefix="/orders", tags=["orders"])

ORDER_EDITORS = ("admin", "merchandiser")

# Default garment workflow stages
DEFAULT_GARMENT_STAGES = [
    {"name": "Trim Submission",   "order": 1, "is_required": True, "expected_days": 7},
    {"name": "Label Submission",  "order": 2, "is_required": True, "expected_days": 7},
    {"name": "1st Fit",           "order": 3, "is_required": True, "expected_days": 14},
    {"name": "2nd Fit",           "order": 4, "is_required": False, "expected_days": 7},
    {"name": "PP Sample",         "order": 5, "is_required": True, "expected_days": 14},
    {"name": "Inline Inspection", "order": 6, "is_required": True, "expected_days": 7},
    {"name": "Final Inspection",  "order": 7, "is_required": True, "expected_days": 7},
    {"name": "TOP Approval",      "order": 8, "is_required": True, "expected_days": 5},
]


async def _get_order_counter(db: AsyncSession, org_id: int) -> str:
    from datetime import datetime, timezone
    year = datetime.now(timezone.utc).year
    count = await db.execute(select(func.count(Order.id)).where(Order.org_id == org_id))
    seq = (count.scalar() or 0) + 1
    return f"ORD-{year}-{seq:03d}"


async def _init_stages(db: AsyncSession, order: Order, org_id: int, template_id: Optional[int]):
    stages = DEFAULT_GARMENT_STAGES
    if template_id:
        tmpl = await db.execute(select(StageTemplate).where(StageTemplate.id == template_id, StageTemplate.org_id == org_id))
        t = tmpl.scalar_one_or_none()
        if t:
            stages = t.stages
    for stage in stages:
        db.add(ProductionTracking(
            order_id=order.id, org_id=org_id,
            stage_name=stage["name"], stage_order=stage["order"], status="pending",
        ))
    await db.flush()


@router.get("", response_model=List[OrderOut])
async def list_orders(
    customer: Optional[str] = Query(None),
    style_no: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(30, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = (select(Order).where(Order.org_id == current_user.org_id)
            .options(selectinload(Order.style))
            .order_by(Order.created_at.desc()))
    if customer:
        stmt = stmt.where(Order.customer.ilike(f"%{customer}%"))
    if style_no:
        stmt = stmt.where(Order.style_no == style_no)
    if status:
        stmt = stmt.where(Order.status == status)
    if q:
        from sqlalchemy import or_
        stmt = stmt.where(or_(Order.order_id.ilike(f"%{q}%"), Order.customer.ilike(f"%{q}%")))
    stmt = stmt.offset((page - 1) * limit).limit(limit)
    result = await db.execute(stmt)
    orders = result.scalars().all()
    return [_order_dict(o) for o in orders]


def _order_dict(o: Order) -> dict:
    d = {c.name: getattr(o, c.name) for c in o.__table__.columns}
    d["style"] = o.style
    return d


@router.post("", response_model=OrderOut)
async def create_order(
    data: OrderCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*ORDER_EDITORS)),
):
    org_id = current_user.org_id
    order_id = await _get_order_counter(db, org_id)
    payload = data.model_dump()
    template_id = payload.pop("template_id", None)
    order = Order(order_id=order_id, org_id=org_id, created_by=current_user.id, **payload)
    db.add(order)
    await db.flush()
    await _init_stages(db, order, org_id, template_id)
    result = await db.execute(select(Order).where(Order.id == order.id).options(selectinload(Order.style)))
    order = result.scalar_one()
    await _add_history(db, style_no=order.style_no, org_id=org_id, user_id=current_user.id,
                       action=f"Order {order.order_id} created for {order.customer}", module="orders",
                       order_id=order.id)
    return _order_dict(order)


@router.get("/{order_id}", response_model=OrderOut)
async def get_order(order_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(Order).where(Order.id == order_id, Order.org_id == current_user.org_id)
        .options(selectinload(Order.style), selectinload(Order.tracking))
    )
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "Order not found")
    d = _order_dict(order)
    d["tracking"] = [{"id": t.id, "stage_name": t.stage_name, "stage_order": t.stage_order, "status": t.status, "planned_date": t.planned_date, "submission_date": t.submission_date, "approval_date": t.approval_date, "remarks": t.remarks, "updated_by": t.updated_by, "created_at": t.created_at, "updated_at": t.updated_at} for t in order.tracking]
    return d


@router.put("/{order_id}", response_model=OrderOut)
async def update_order(
    order_id: int, data: OrderUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*ORDER_EDITORS)),
):
    result = await db.execute(select(Order).where(Order.id == order_id, Order.org_id == current_user.org_id).options(selectinload(Order.style)))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "Not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(order, k, v)
    await db.flush()
    await db.refresh(order)
    await _add_history(db, style_no=order.style_no, org_id=current_user.org_id, user_id=current_user.id,
                       action="Order updated", module="orders", order_id=order.id)
    return _order_dict(order)


@router.delete("/{order_id}")
async def delete_order(order_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin"))):
    result = await db.execute(select(Order).where(Order.id == order_id, Order.org_id == current_user.org_id))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "Not found")
    await db.delete(order)
    return {"message": "Deleted"}
