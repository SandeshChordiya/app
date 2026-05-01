"""Sales Order Management — B2B Sales Orders linked to Style Numbers."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_
from sqlalchemy.orm import selectinload
from typing import List, Optional
from datetime import datetime, timezone, date as date_type

from database import get_db
from models import SalesOrder, Order, User, StyleMaster
from core.deps import get_current_user, require_roles
from core.auth import _add_history

router = APIRouter(prefix="/sales-orders", tags=["sales-orders"])

SO_EDITORS = ("admin", "merchandiser")
VALID_STATUS = ["draft", "confirmed", "in_production", "completed", "shipped", "invoiced"]


async def _next_so_number(db: AsyncSession, org_id: int) -> str:
    year = datetime.now(timezone.utc).year
    count = await db.execute(select(func.count(SalesOrder.id)).where(SalesOrder.org_id == org_id))
    seq = (count.scalar() or 0) + 1
    return f"SO-{year}-{seq:03d}"


def _so_dict(so: SalesOrder, style: Optional[StyleMaster] = None) -> dict:
    d = {c.name: getattr(so, c.name) for c in so.__table__.columns}
    if style:
        d["style"] = {"style_no": style.style_no, "style_name": style.style_name, "category": style.category, "season": style.season}
    # Invoice-ready structure for future EDI
    d["invoice_ready"] = {
        "so_number": so.so_number, "customer": so.customer,
        "style_no": so.style_no, "quantity": so.quantity,
        "unit_price": float(so.unit_price or 0), "currency": so.currency,
        "total_value": float((so.unit_price or 0) * so.quantity),
        "delivery_date": str(so.delivery_date) if so.delivery_date else None,
        "destination": so.destination,
    }
    return d


@router.get("", response_model=List[dict])
async def list_sales_orders(
    customer: Optional[str] = Query(None),
    style_no: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(30, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(SalesOrder).where(SalesOrder.org_id == current_user.org_id).order_by(SalesOrder.created_at.desc())
    if customer:
        stmt = stmt.where(SalesOrder.customer.ilike(f"%{customer}%"))
    if style_no:
        stmt = stmt.where(SalesOrder.style_no == style_no)
    if status:
        stmt = stmt.where(SalesOrder.status == status)
    if q:
        stmt = stmt.where(or_(SalesOrder.so_number.ilike(f"%{q}%"), SalesOrder.customer.ilike(f"%{q}%")))
    stmt = stmt.offset((page - 1) * limit).limit(limit)
    result = await db.execute(stmt)
    orders = result.scalars().all()
    out = []
    for so in orders:
        style_res = await db.execute(select(StyleMaster).where(StyleMaster.style_no == so.style_no))
        style = style_res.scalar_one_or_none()
        out.append(_so_dict(so, style))
    return out


@router.post("", response_model=dict)
async def create_sales_order(
    data: dict,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*SO_EDITORS)),
):
    org_id = current_user.org_id
    so_number = await _next_so_number(db, org_id)
    # Parse date strings to Python date objects (SQLite requires this)
    for date_field in ("order_date", "delivery_date"):
        if date_field in data and isinstance(data[date_field], str):
            try:
                data[date_field] = datetime.strptime(data[date_field], "%Y-%m-%d").date()
            except (ValueError, TypeError):
                data[date_field] = None
    so = SalesOrder(org_id=org_id, so_number=so_number, created_by=current_user.id, **data)
    db.add(so)
    await db.flush()
    await db.refresh(so)
    await _add_history(db, style_no=so.style_no, org_id=org_id, user_id=current_user.id,
                       action=f"Sales Order {so_number} created for {so.customer}", module="orders")
    return _so_dict(so)


@router.get("/{so_id}", response_model=dict)
async def get_sales_order(so_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(SalesOrder).where(SalesOrder.id == so_id, SalesOrder.org_id == current_user.org_id))
    so = result.scalar_one_or_none()
    if not so:
        raise HTTPException(404, "Sales order not found")
    style_res = await db.execute(select(StyleMaster).where(StyleMaster.style_no == so.style_no))
    style = style_res.scalar_one_or_none()
    # Also fetch linked production order if any
    prod_order = None
    if so.linked_order_id:
        po_res = await db.execute(select(Order).where(Order.id == so.linked_order_id))
        prod_order = po_res.scalar_one_or_none()
    d = _so_dict(so, style)
    if prod_order:
        d["production_order"] = {c.name: getattr(prod_order, c.name) for c in prod_order.__table__.columns}
    return d


@router.put("/{so_id}", response_model=dict)
async def update_sales_order(
    so_id: int, data: dict,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*SO_EDITORS)),
):
    result = await db.execute(select(SalesOrder).where(SalesOrder.id == so_id, SalesOrder.org_id == current_user.org_id))
    so = result.scalar_one_or_none()
    if not so:
        raise HTTPException(404, "Not found")
    old_status = so.status
    # Parse date strings for all date fields
    for date_field in ("order_date", "delivery_date"):
        if date_field in data and isinstance(data[date_field], str):
            try:
                data[date_field] = datetime.strptime(data[date_field], "%Y-%m-%d").date()
            except (ValueError, TypeError):
                data[date_field] = None
    for k, v in data.items():
        if hasattr(so, k) and k not in ("id", "org_id", "so_number"):
            setattr(so, k, v)
    if "status" in data and data["status"] != old_status:
        await _add_history(db, style_no=so.style_no, org_id=current_user.org_id, user_id=current_user.id,
                           action=f"SO {so.so_number}: {old_status} → {data['status']}", module="orders")
    await db.flush()
    await db.refresh(so)
    return _so_dict(so)


@router.delete("/{so_id}")
async def delete_sales_order(so_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin"))):
    result = await db.execute(select(SalesOrder).where(SalesOrder.id == so_id, SalesOrder.org_id == current_user.org_id))
    so = result.scalar_one_or_none()
    if not so:
        raise HTTPException(404, "Not found")
    await db.delete(so)
    return {"message": "Deleted"}


@router.post("/{so_id}/link-production", response_model=dict)
async def link_to_production(
    so_id: int, data: dict,  # {order_id}
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*SO_EDITORS)),
):
    """Link a Sales Order to an existing Production Order."""
    result = await db.execute(select(SalesOrder).where(SalesOrder.id == so_id, SalesOrder.org_id == current_user.org_id))
    so = result.scalar_one_or_none()
    if not so:
        raise HTTPException(404, "Not found")
    so.linked_order_id = data.get("order_id")
    so.status = "in_production"
    await db.flush()
    await db.refresh(so)
    await _add_history(db, style_no=so.style_no, org_id=current_user.org_id, user_id=current_user.id,
                       action=f"SO {so.so_number} linked to Production Order #{data.get('order_id')}", module="orders")
    return _so_dict(so)


@router.get("/{so_id}/invoice-preview", response_model=dict)
async def invoice_preview(so_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Returns EDI-ready invoice structure (for future integration)."""
    result = await db.execute(select(SalesOrder).where(SalesOrder.id == so_id, SalesOrder.org_id == current_user.org_id))
    so = result.scalar_one_or_none()
    if not so:
        raise HTTPException(404, "Not found")
    return {
        "document_type": "INVOICE",
        "edi_version": "X12-810",
        "so_number": so.so_number,
        "customer": so.customer,
        "style_no": so.style_no,
        "line_items": [{"line": 1, "style_no": so.style_no, "quantity": so.quantity, "unit_price": float(so.unit_price or 0), "amount": float((so.unit_price or 0) * so.quantity), "currency": so.currency}],
        "total_amount": float((so.unit_price or 0) * so.quantity),
        "currency": so.currency,
        "delivery_date": str(so.delivery_date) if so.delivery_date else None,
        "destination": so.destination,
        "notes": "EDI-ready structure — connect EDI provider to activate",
    }
