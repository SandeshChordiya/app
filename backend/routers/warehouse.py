from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List, Optional

from database import get_db
from models import FabricInventory, FabricAllocation, FabricReceipt, User
from schemas import FabricInventoryOut, FabricAllocationCreate, FabricAllocationUpdate, FabricAllocationOut
from core.deps import get_current_user, require_roles, log_activity, create_notification

router = APIRouter(tags=["warehouse"])


@router.get("/warehouse/inventory", response_model=List[FabricInventoryOut])
async def get_all_inventory(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    org_id = current_user.org_id
    result = await db.execute(
        select(FabricInventory)
        .where(FabricInventory.org_id == org_id)
        .options(selectinload(FabricInventory.fabric))
        .order_by(FabricInventory.fabric_id)
    )
    items = result.scalars().all()
    out = []
    for inv in items:
        out.append({
            "id": inv.id, "org_id": inv.org_id, "fabric_id": inv.fabric_id,
            "total_received": float(inv.total_received),
            "allocated_qty": float(inv.allocated_qty),
            "used_qty": float(inv.used_qty),
            "warehouse_location": inv.warehouse_location,
            "last_updated": inv.last_updated,
            "fabric": inv.fabric,
        })
    return out


@router.get("/warehouse/receipts", response_model=List[dict])
async def get_all_receipts(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    org_id = current_user.org_id
    result = await db.execute(
        select(FabricReceipt).where(FabricReceipt.org_id == org_id).order_by(FabricReceipt.created_at.desc()).limit(50)
    )
    receipts = result.scalars().all()
    return [{"id": r.id, "fabric_id": r.fabric_id, "fabric_order_id": r.fabric_order_id, "received_qty": float(r.received_qty), "received_date": str(r.received_date) if r.received_date else None, "batch_number": r.batch_number, "warehouse_location": r.warehouse_location, "quality_status": r.quality_status, "created_at": r.created_at} for r in receipts]


@router.get("/warehouse/allocations", response_model=List[FabricAllocationOut])
async def get_all_allocations(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    org_id = current_user.org_id
    result = await db.execute(
        select(FabricAllocation)
        .where(FabricAllocation.org_id == org_id)
        .options(selectinload(FabricAllocation.fabric), selectinload(FabricAllocation.style))
        .order_by(FabricAllocation.created_at.desc())
    )
    allocations = result.scalars().all()
    out = []
    for a in allocations:
        out.append({
            "id": a.id, "org_id": a.org_id, "fabric_id": a.fabric_id, "style_id": a.style_id,
            "production_order_id": a.production_order_id, "allocated_qty": float(a.allocated_qty),
            "used_qty": float(a.used_qty), "yield_ratio": float(a.yield_ratio) if a.yield_ratio else None,
            "status": a.status, "notes": a.notes, "created_at": a.created_at, "updated_at": a.updated_at,
            "fabric": a.fabric, "style": a.style,
        })
    return out


@router.post("/warehouse/allocations", response_model=FabricAllocationOut)
async def allocate_fabric(
    data: FabricAllocationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser", "designer")),
):
    org_id = current_user.org_id

    # Check available inventory
    inv_res = await db.execute(select(FabricInventory).where(FabricInventory.fabric_id == data.fabric_id, FabricInventory.org_id == org_id))
    inv = inv_res.scalar_one_or_none()
    if not inv:
        raise HTTPException(400, "No inventory record for this fabric")

    available = float(inv.total_received) - float(inv.allocated_qty)
    if data.allocated_qty > available:
        raise HTTPException(400, f"Insufficient stock. Available: {available:.2f}, Requested: {data.allocated_qty}")

    # Create allocation
    alloc = FabricAllocation(org_id=org_id, allocated_by=current_user.id, **data.model_dump())
    db.add(alloc)

    # Update inventory
    inv.allocated_qty = float(inv.allocated_qty) + data.allocated_qty
    await db.flush()
    await db.refresh(alloc)

    # Check if below minimum stock
    from models import Fabric
    fab_res = await db.execute(select(Fabric).where(Fabric.id == data.fabric_id))
    fabric = fab_res.scalar_one_or_none()
    remaining = float(inv.total_received) - float(inv.allocated_qty)
    if fabric and fabric.min_stock_level and remaining < float(fabric.min_stock_level):
        await create_notification(db, org_id=org_id, title="Low Stock Alert",
            message=f"Fabric '{fabric.name}' ({fabric.fabric_code}) is below minimum stock level. Available: {remaining:.2f} {fabric.unit}",
            type="warning", entity_type="fabric", entity_id=fabric.id)

    await log_activity(db, current_user.id, "CREATE", "fabric_allocation", alloc.id, org_id=org_id)
    return {"id": alloc.id, "org_id": alloc.org_id, "fabric_id": alloc.fabric_id, "style_id": alloc.style_id, "production_order_id": alloc.production_order_id, "allocated_qty": float(alloc.allocated_qty), "used_qty": float(alloc.used_qty), "yield_ratio": float(alloc.yield_ratio) if alloc.yield_ratio else None, "status": alloc.status, "notes": alloc.notes, "created_at": alloc.created_at, "updated_at": alloc.updated_at, "fabric": None, "style": None}


@router.put("/warehouse/allocations/{alloc_id}", response_model=FabricAllocationOut)
async def update_allocation(
    alloc_id: int, data: FabricAllocationUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser", "designer")),
):
    result = await db.execute(select(FabricAllocation).where(FabricAllocation.id == alloc_id, FabricAllocation.org_id == current_user.org_id))
    alloc = result.scalar_one_or_none()
    if not alloc:
        raise HTTPException(404, "Allocation not found")

    if data.used_qty is not None:
        old_used = float(alloc.used_qty)
        alloc.used_qty = data.used_qty
        # Update inventory used_qty
        inv_res = await db.execute(select(FabricInventory).where(FabricInventory.fabric_id == alloc.fabric_id, FabricInventory.org_id == current_user.org_id))
        inv = inv_res.scalar_one_or_none()
        if inv:
            inv.used_qty = float(inv.used_qty) + (data.used_qty - old_used)

    if data.status is not None:
        old_status = alloc.status
        alloc.status = data.status
        if data.status == "released" and old_status != "released":
            # Release back to inventory
            inv_res = await db.execute(select(FabricInventory).where(FabricInventory.fabric_id == alloc.fabric_id, FabricInventory.org_id == current_user.org_id))
            inv = inv_res.scalar_one_or_none()
            if inv:
                inv.allocated_qty = max(0, float(inv.allocated_qty) - float(alloc.allocated_qty))

    if data.notes is not None:
        alloc.notes = data.notes

    await db.flush()
    await db.refresh(alloc)
    return {"id": alloc.id, "org_id": alloc.org_id, "fabric_id": alloc.fabric_id, "style_id": alloc.style_id, "production_order_id": alloc.production_order_id, "allocated_qty": float(alloc.allocated_qty), "used_qty": float(alloc.used_qty), "yield_ratio": float(alloc.yield_ratio) if alloc.yield_ratio else None, "status": alloc.status, "notes": alloc.notes, "created_at": alloc.created_at, "updated_at": alloc.updated_at, "fabric": None, "style": None}
