from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from database import get_db
from models import Vendor, StyleVendor, User
from schemas import VendorCreate, VendorUpdate, VendorOut, StyleVendorCreate, StyleVendorOut
from core.deps import get_current_user, require_roles, log_activity

router = APIRouter(tags=["vendors"])


@router.get("/vendors", response_model=List[VendorOut])
async def list_vendors(db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(Vendor).order_by(Vendor.name))
    return result.scalars().all()


@router.post("/vendors", response_model=VendorOut)
async def create_vendor(
    data: VendorCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser"))
):
    vendor = Vendor(**data.model_dump())
    db.add(vendor)
    await db.flush()
    await db.refresh(vendor)
    await log_activity(db, current_user.id, "CREATE", "vendor", vendor.id, new_values={"name": vendor.name})
    return vendor


@router.put("/vendors/{vendor_id}", response_model=VendorOut)
async def update_vendor(
    vendor_id: int, data: VendorUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser"))
):
    result = await db.execute(select(Vendor).where(Vendor.id == vendor_id))
    vendor = result.scalar_one_or_none()
    if not vendor:
        raise HTTPException(404, "Vendor not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(vendor, k, v)
    await db.flush()
    await db.refresh(vendor)
    return vendor


@router.delete("/vendors/{vendor_id}")
async def delete_vendor(
    vendor_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin"))
):
    result = await db.execute(select(Vendor).where(Vendor.id == vendor_id))
    vendor = result.scalar_one_or_none()
    if not vendor:
        raise HTTPException(404, "Vendor not found")
    await db.delete(vendor)
    return {"message": "Deleted"}


# ─── Style-Vendor Assignment ──────────────────────────────────────────────────

@router.get("/styles/{style_id}/vendors", response_model=List[StyleVendorOut])
async def get_style_vendors(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(StyleVendor).where(StyleVendor.style_id == style_id))
    svs = result.scalars().all()
    # Eagerly load vendor details
    out = []
    for sv in svs:
        vr = await db.execute(select(Vendor).where(Vendor.id == sv.vendor_id))
        vendor = vr.scalar_one_or_none()
        sv.vendor = vendor
        out.append(sv)
    return out


@router.post("/styles/{style_id}/vendors", response_model=StyleVendorOut)
async def assign_vendor(
    style_id: int, data: StyleVendorCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser"))
):
    # Check if already assigned
    existing = await db.execute(select(StyleVendor).where(StyleVendor.style_id == style_id, StyleVendor.vendor_id == data.vendor_id))
    if existing.scalar_one_or_none():
        raise HTTPException(400, "Vendor already assigned to this style")
    sv = StyleVendor(style_id=style_id, **data.model_dump())
    db.add(sv)
    await db.flush()
    await db.refresh(sv)
    await log_activity(db, current_user.id, "CREATE", "style_vendor", sv.id, style_id)
    vr = await db.execute(select(Vendor).where(Vendor.id == sv.vendor_id))
    sv.vendor = vr.scalar_one_or_none()
    return sv


@router.delete("/styles/{style_id}/vendors/{sv_id}")
async def remove_vendor(
    style_id: int, sv_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "merchandiser"))
):
    result = await db.execute(select(StyleVendor).where(StyleVendor.id == sv_id, StyleVendor.style_id == style_id))
    sv = result.scalar_one_or_none()
    if not sv:
        raise HTTPException(404, "Assignment not found")
    await db.delete(sv)
    return {"message": "Removed"}
