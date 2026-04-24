from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List, Optional

from database import get_db
from models import Fabric, FabricInventory, User
from schemas import FabricCreate, FabricUpdate, FabricOut, FabricInventoryOut
from core.deps import get_current_user, require_roles, log_activity

router = APIRouter(prefix="/fabrics", tags=["fabrics"])


@router.get("", response_model=List[FabricOut])
async def list_fabrics(
    q: Optional[str] = Query(None),
    type: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    org_id = current_user.org_id
    stmt = select(Fabric).where(Fabric.org_id == org_id).order_by(Fabric.fabric_code)
    if q:
        from sqlalchemy import or_
        stmt = stmt.where(or_(Fabric.name.ilike(f"%{q}%"), Fabric.fabric_code.ilike(f"%{q}%")))
    if type:
        stmt = stmt.where(Fabric.type == type)
    result = await db.execute(stmt)
    return result.scalars().all()


@router.post("", response_model=FabricOut)
async def create_fabric(
    data: FabricCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser")),
):
    org_id = current_user.org_id
    fabric = Fabric(org_id=org_id, created_by=current_user.id, **data.model_dump())
    db.add(fabric)
    await db.flush()
    # Initialize inventory record
    inv = FabricInventory(org_id=org_id, fabric_id=fabric.id)
    db.add(inv)
    await db.flush()
    await db.refresh(fabric)
    await log_activity(db, current_user.id, "CREATE", "fabric", fabric.id, org_id=org_id, new_values={"fabric_code": fabric.fabric_code, "name": fabric.name})
    return fabric


@router.get("/{fabric_id}", response_model=FabricOut)
async def get_fabric(fabric_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Fabric).where(Fabric.id == fabric_id, Fabric.org_id == current_user.org_id))
    fabric = result.scalar_one_or_none()
    if not fabric:
        raise HTTPException(404, "Fabric not found")
    return fabric


@router.put("/{fabric_id}", response_model=FabricOut)
async def update_fabric(
    fabric_id: int, data: FabricUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser")),
):
    result = await db.execute(select(Fabric).where(Fabric.id == fabric_id, Fabric.org_id == current_user.org_id))
    fabric = result.scalar_one_or_none()
    if not fabric:
        raise HTTPException(404, "Fabric not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(fabric, k, v)
    await db.flush()
    await db.refresh(fabric)
    return fabric


@router.delete("/{fabric_id}")
async def delete_fabric(fabric_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin"))):
    result = await db.execute(select(Fabric).where(Fabric.id == fabric_id, Fabric.org_id == current_user.org_id))
    fabric = result.scalar_one_or_none()
    if not fabric:
        raise HTTPException(404, "Fabric not found")
    await db.delete(fabric)
    return {"message": "Deleted"}


@router.get("/{fabric_id}/inventory", response_model=FabricInventoryOut)
async def get_fabric_inventory(fabric_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(FabricInventory).where(FabricInventory.fabric_id == fabric_id, FabricInventory.org_id == current_user.org_id)
        .options(selectinload(FabricInventory.fabric))
    )
    inv = result.scalar_one_or_none()
    if not inv:
        raise HTTPException(404, "Inventory record not found")
    out = {"id": inv.id, "org_id": inv.org_id, "fabric_id": inv.fabric_id, "total_received": float(inv.total_received), "allocated_qty": float(inv.allocated_qty), "used_qty": float(inv.used_qty), "warehouse_location": inv.warehouse_location, "last_updated": inv.last_updated, "fabric": inv.fabric}
    return out
