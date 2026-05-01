"""Inventory Management — Raw Materials, WIP, Finished Goods, Stock Movements."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from typing import List, Optional
from datetime import datetime, timezone

from database import get_db
from models import (
    InventoryRawMaterial, InventoryWIP, InventoryFinishedGoods,
    StockMovement, User
)
from core.deps import get_current_user, require_roles
from core.auth import _add_history

router = APIRouter(prefix="/inventory", tags=["inventory"])

INV_EDITORS = ("admin", "production", "merchandiser")


# ─── DASHBOARD ────────────────────────────────────────────────────────────────

@router.get("/dashboard")
async def inventory_dashboard(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    org_id = current_user.org_id

    # Raw material totals + low stock count
    rm = await db.execute(
        select(
            func.count(InventoryRawMaterial.id).label("items"),
            func.coalesce(func.sum(InventoryRawMaterial.on_hand_qty), 0).label("total_qty"),
        ).where(InventoryRawMaterial.org_id == org_id)
    )
    rm_row = rm.first()

    low_stock = await db.execute(
        select(func.count(InventoryRawMaterial.id)).where(
            InventoryRawMaterial.org_id == org_id,
            InventoryRawMaterial.min_qty.is_not(None),
            InventoryRawMaterial.on_hand_qty < InventoryRawMaterial.min_qty,
        )
    )
    low_stock_count = low_stock.scalar() or 0

    # WIP totals
    wip = await db.execute(
        select(func.count(InventoryWIP.id).label("items"), func.coalesce(func.sum(InventoryWIP.quantity), 0).label("qty"))
        .where(InventoryWIP.org_id == org_id)
    )
    wip_row = wip.first()

    # Finished goods available
    fg = await db.execute(
        select(
            func.count(InventoryFinishedGoods.id).label("items"),
            func.coalesce(func.sum(InventoryFinishedGoods.quantity), 0).label("total"),
            func.coalesce(func.sum(InventoryFinishedGoods.shipped_qty), 0).label("shipped"),
        ).where(InventoryFinishedGoods.org_id == org_id)
    )
    fg_row = fg.first()

    # Recent movements
    mvt = await db.execute(
        select(StockMovement).where(StockMovement.org_id == org_id)
        .order_by(StockMovement.created_at.desc()).limit(10)
    )

    return {
        "raw_materials": {"items": rm_row.items or 0, "total_qty": float(rm_row.total_qty or 0), "low_stock_alerts": low_stock_count},
        "wip": {"items": wip_row.items or 0, "total_qty": int(wip_row.qty or 0)},
        "finished_goods": {"items": fg_row.items or 0, "total_qty": int(fg_row.total or 0), "shipped_qty": int(fg_row.shipped or 0), "available": int((fg_row.total or 0) - (fg_row.shipped or 0))},
        "recent_movements": [{"id": m.id, "style_no": m.style_no, "inventory_type": m.inventory_type, "movement_type": m.movement_type, "quantity": float(m.quantity), "created_at": m.created_at} for m in mvt.scalars().all()],
    }


# ─── RAW MATERIALS ────────────────────────────────────────────────────────────

@router.get("/raw-materials", response_model=List[dict])
async def list_raw_materials(
    style_no: Optional[str] = Query(None),
    item_type: Optional[str] = Query(None),
    low_stock_only: bool = Query(False),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(InventoryRawMaterial).where(InventoryRawMaterial.org_id == current_user.org_id).order_by(InventoryRawMaterial.style_no)
    if style_no:
        stmt = stmt.where(InventoryRawMaterial.style_no == style_no)
    if item_type:
        stmt = stmt.where(InventoryRawMaterial.item_type == item_type)
    if low_stock_only:
        stmt = stmt.where(InventoryRawMaterial.min_qty.is_not(None), InventoryRawMaterial.on_hand_qty < InventoryRawMaterial.min_qty)
    result = await db.execute(stmt)
    items = result.scalars().all()
    return [_rm_dict(i) for i in items]


def _rm_dict(i: InventoryRawMaterial) -> dict:
    return {c.name: getattr(i, c.name) for c in i.__table__.columns}


@router.post("/raw-materials", response_model=dict)
async def create_raw_material(
    data: dict,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*INV_EDITORS)),
):
    item = InventoryRawMaterial(org_id=current_user.org_id, **data)
    db.add(item)
    await db.flush()
    await db.refresh(item)
    return _rm_dict(item)


@router.put("/raw-materials/{item_id}", response_model=dict)
async def update_raw_material(
    item_id: int, data: dict,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*INV_EDITORS)),
):
    result = await db.execute(select(InventoryRawMaterial).where(InventoryRawMaterial.id == item_id, InventoryRawMaterial.org_id == current_user.org_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "Item not found")
    for k, v in data.items():
        if hasattr(item, k) and k not in ("id", "org_id"):
            setattr(item, k, v)
    await db.flush()
    await db.refresh(item)
    return _rm_dict(item)


@router.post("/raw-materials/{item_id}/grn", response_model=dict)
async def goods_received(
    item_id: int,
    data: dict,  # {quantity, reference_no, notes, color, size}
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*INV_EDITORS)),
):
    """Goods Receipt Note — add stock to raw materials."""
    result = await db.execute(select(InventoryRawMaterial).where(InventoryRawMaterial.id == item_id, InventoryRawMaterial.org_id == current_user.org_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "Item not found")
    qty = float(data.get("quantity", 0))
    item.on_hand_qty = float(item.on_hand_qty) + qty
    movement = StockMovement(
        org_id=current_user.org_id, style_no=item.style_no,
        inventory_type="raw_material", movement_type="grn_in",
        quantity=qty, color=data.get("color"), size=data.get("size"),
        reference_no=data.get("reference_no"), notes=data.get("notes"),
        created_by=current_user.id,
    )
    db.add(movement)
    await db.flush()
    await db.refresh(item)
    return _rm_dict(item)


# ─── WIP INVENTORY ────────────────────────────────────────────────────────────

@router.get("/wip", response_model=List[dict])
async def list_wip(
    style_no: Optional[str] = Query(None),
    stage: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(InventoryWIP).where(InventoryWIP.org_id == current_user.org_id).order_by(InventoryWIP.updated_at.desc())
    if style_no:
        stmt = stmt.where(InventoryWIP.style_no == style_no)
    if stage:
        stmt = stmt.where(InventoryWIP.stage == stage)
    result = await db.execute(stmt)
    return [{c.name: getattr(i, c.name) for c in i.__table__.columns} for i in result.scalars().all()]


@router.put("/wip/{wip_id}", response_model=dict)
async def update_wip(
    wip_id: int, data: dict,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*INV_EDITORS)),
):
    result = await db.execute(select(InventoryWIP).where(InventoryWIP.id == wip_id, InventoryWIP.org_id == current_user.org_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "WIP item not found")
    old_qty = item.quantity
    for k, v in data.items():
        if hasattr(item, k) and k not in ("id", "org_id"):
            setattr(item, k, v)
    await db.flush()
    # Log movement if qty changed
    if "quantity" in data and data["quantity"] != old_qty:
        db.add(StockMovement(org_id=current_user.org_id, style_no=item.style_no, inventory_type="wip",
                             movement_type="adjustment", quantity=data["quantity"] - old_qty,
                             reference_no=f"WIP-{wip_id}", created_by=current_user.id))
        await db.flush()
    await db.refresh(item)
    return {c.name: getattr(item, c.name) for c in item.__table__.columns}


# ─── FINISHED GOODS ───────────────────────────────────────────────────────────

@router.get("/finished-goods", response_model=List[dict])
async def list_finished_goods(
    style_no: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(InventoryFinishedGoods).where(InventoryFinishedGoods.org_id == current_user.org_id).order_by(InventoryFinishedGoods.created_at.desc())
    if style_no:
        stmt = stmt.where(InventoryFinishedGoods.style_no == style_no)
    result = await db.execute(stmt)
    return [{c.name: getattr(i, c.name) for c in i.__table__.columns} for i in result.scalars().all()]


@router.post("/finished-goods", response_model=dict)
async def add_finished_goods(
    data: dict,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*INV_EDITORS)),
):
    item = InventoryFinishedGoods(org_id=current_user.org_id, **data)
    db.add(item)
    movement = StockMovement(org_id=current_user.org_id, style_no=data.get("style_no"), inventory_type="finished_goods",
                             movement_type="production", quantity=data.get("quantity", 0),
                             color=data.get("color"), size=data.get("size"),
                             reference_no=f"ORD-{data.get('order_id')}", created_by=current_user.id)
    db.add(movement)
    await db.flush()
    await db.refresh(item)
    return {c.name: getattr(item, c.name) for c in item.__table__.columns}


@router.post("/finished-goods/{item_id}/ship", response_model=dict)
async def ship_finished_goods(
    item_id: int, data: dict,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*INV_EDITORS)),
):
    result = await db.execute(select(InventoryFinishedGoods).where(InventoryFinishedGoods.id == item_id, InventoryFinishedGoods.org_id == current_user.org_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "Not found")
    ship_qty = int(data.get("quantity", 0))
    available = item.quantity - item.shipped_qty
    if ship_qty > available:
        raise HTTPException(400, f"Only {available} units available to ship")
    item.shipped_qty += ship_qty
    db.add(StockMovement(org_id=current_user.org_id, style_no=item.style_no, inventory_type="finished_goods",
                         movement_type="shipment", quantity=-ship_qty,
                         reference_no=data.get("reference_no"), created_by=current_user.id))
    await db.flush()
    await db.refresh(item)
    return {c.name: getattr(item, c.name) for c in item.__table__.columns}


# ─── STOCK MOVEMENTS ──────────────────────────────────────────────────────────

@router.get("/movements", response_model=List[dict])
async def list_movements(
    style_no: Optional[str] = Query(None),
    inventory_type: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(StockMovement).where(StockMovement.org_id == current_user.org_id).order_by(StockMovement.created_at.desc()).limit(limit)
    if style_no:
        stmt = stmt.where(StockMovement.style_no == style_no)
    if inventory_type:
        stmt = stmt.where(StockMovement.inventory_type == inventory_type)
    result = await db.execute(stmt)
    return [{c.name: getattr(m, c.name) for c in m.__table__.columns} for m in result.scalars().all()]


@router.post("/adjustments", response_model=dict)
async def manual_adjustment(
    data: dict,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser")),
):
    """Manual stock adjustment with audit trail."""
    movement = StockMovement(org_id=current_user.org_id, movement_type="adjustment", created_by=current_user.id, **data)
    db.add(movement)
    await db.flush()
    await _add_history(db, style_no=data.get("style_no"), org_id=current_user.org_id, user_id=current_user.id,
                       action=f"Manual inventory adjustment: {data.get('quantity')} {data.get('inventory_type')}", module="inventory")
    return {c.name: getattr(movement, c.name) for c in movement.__table__.columns}
