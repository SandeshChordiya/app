from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_
from typing import Optional, List

from database import get_db
from models import Style, StyleImage, Colorway, Size, User
from schemas import (
    StyleCreate, StyleUpdate, StyleOut,
    StyleImageCreate, StyleImageOut,
    ColorwayCreate, ColorwayOut,
    SizeCreate, SizeOut
)
from core.deps import get_current_user, require_roles, log_activity

router = APIRouter(prefix="/styles", tags=["styles"])


def _style_to_dict(style: Style) -> dict:
    return {
        "id": style.id, "style_number": style.style_number,
        "name": style.name, "season": style.season,
        "category": style.category, "status": style.status,
    }


@router.get("", response_model=List[StyleOut])
async def list_styles(
    q: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    season: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(Style).order_by(Style.created_at.desc())
    if q:
        stmt = stmt.where(or_(
            Style.style_number.ilike(f"%{q}%"),
            Style.name.ilike(f"%{q}%"),
            Style.category.ilike(f"%{q}%"),
        ))
    if status:
        stmt = stmt.where(Style.status == status)
    if category:
        stmt = stmt.where(Style.category == category)
    if season:
        stmt = stmt.where(Style.season == season)

    # Vendor can only see styles assigned to them
    if current_user.role == "vendor":
        from models import StyleVendor, Vendor
        vendor_result = await db.execute(select(Vendor).where(Vendor.user_id == current_user.id))
        vendor = vendor_result.scalar_one_or_none()
        if vendor:
            sv_result = await db.execute(select(StyleVendor.style_id).where(StyleVendor.vendor_id == vendor.id))
            style_ids = [r[0] for r in sv_result.all()]
            stmt = stmt.where(Style.id.in_(style_ids))
        else:
            return []

    offset = (page - 1) * limit
    stmt = stmt.offset(offset).limit(limit)
    result = await db.execute(stmt)
    return result.scalars().all()


@router.post("", response_model=StyleOut)
async def create_style(
    data: StyleCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser")),
):
    existing = await db.execute(select(Style).where(Style.style_number == data.style_number))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Style number already exists")
    style = Style(**data.model_dump(), created_by=current_user.id)
    db.add(style)
    await db.flush()
    await db.refresh(style)
    await log_activity(db, current_user.id, "CREATE", "style", style.id, style.id, new_values=_style_to_dict(style))
    return style


@router.get("/{style_id}", response_model=StyleOut)
async def get_style(
    style_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(Style).where(Style.id == style_id))
    style = result.scalar_one_or_none()
    if not style:
        raise HTTPException(status_code=404, detail="Style not found")
    return style


@router.put("/{style_id}", response_model=StyleOut)
async def update_style(
    style_id: int,
    data: StyleUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser")),
):
    result = await db.execute(select(Style).where(Style.id == style_id))
    style = result.scalar_one_or_none()
    if not style:
        raise HTTPException(status_code=404, detail="Style not found")
    old = _style_to_dict(style)
    for key, value in data.model_dump(exclude_none=True).items():
        setattr(style, key, value)
    await db.flush()
    await db.refresh(style)
    await log_activity(db, current_user.id, "UPDATE", "style", style.id, style.id, old_values=old, new_values=_style_to_dict(style))
    return style


@router.delete("/{style_id}")
async def delete_style(
    style_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer")),
):
    result = await db.execute(select(Style).where(Style.id == style_id))
    style = result.scalar_one_or_none()
    if not style:
        raise HTTPException(status_code=404, detail="Style not found")
    await log_activity(db, current_user.id, "DELETE", "style", style.id, style.id, old_values=_style_to_dict(style))
    await db.delete(style)
    return {"message": "Style deleted"}


# ─── Colorways ────────────────────────────────────────────────────────────────

@router.get("/{style_id}/colorways", response_model=List[ColorwayOut])
async def get_colorways(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(Colorway).where(Colorway.style_id == style_id))
    return result.scalars().all()


@router.post("/{style_id}/colorways", response_model=ColorwayOut)
async def add_colorway(style_id: int, data: ColorwayCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))):
    cw = Colorway(style_id=style_id, **data.model_dump())
    db.add(cw)
    await db.flush()
    await db.refresh(cw)
    await log_activity(db, current_user.id, "CREATE", "colorway", cw.id, style_id)
    return cw


@router.delete("/{style_id}/colorways/{cw_id}")
async def delete_colorway(style_id: int, cw_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))):
    result = await db.execute(select(Colorway).where(Colorway.id == cw_id, Colorway.style_id == style_id))
    cw = result.scalar_one_or_none()
    if not cw:
        raise HTTPException(404, "Colorway not found")
    await db.delete(cw)
    return {"message": "Deleted"}


# ─── Sizes ────────────────────────────────────────────────────────────────────

@router.get("/{style_id}/sizes", response_model=List[SizeOut])
async def get_sizes(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(Size).where(Size.style_id == style_id).order_by(Size.sort_order))
    return result.scalars().all()


@router.post("/{style_id}/sizes", response_model=SizeOut)
async def add_size(style_id: int, data: SizeCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))):
    size = Size(style_id=style_id, **data.model_dump())
    db.add(size)
    await db.flush()
    await db.refresh(size)
    return size


@router.delete("/{style_id}/sizes/{size_id}")
async def delete_size(style_id: int, size_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(require_roles("admin", "designer", "merchandiser"))):
    result = await db.execute(select(Size).where(Size.id == size_id, Size.style_id == style_id))
    size = result.scalar_one_or_none()
    if not size:
        raise HTTPException(404, "Size not found")
    await db.delete(size)
    return {"message": "Deleted"}


# ─── Images ───────────────────────────────────────────────────────────────────

@router.get("/{style_id}/images", response_model=List[StyleImageOut])
async def get_images(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(StyleImage).where(StyleImage.style_id == style_id))
    return result.scalars().all()


@router.post("/{style_id}/images", response_model=StyleImageOut)
async def add_image(style_id: int, data: StyleImageCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))):
    img = StyleImage(style_id=style_id, uploaded_by=current_user.id, **data.model_dump())
    db.add(img)
    await db.flush()
    await db.refresh(img)
    await log_activity(db, current_user.id, "CREATE", "style_image", img.id, style_id)
    return img


@router.delete("/{style_id}/images/{img_id}")
async def delete_image(style_id: int, img_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))):
    result = await db.execute(select(StyleImage).where(StyleImage.id == img_id, StyleImage.style_id == style_id))
    img = result.scalar_one_or_none()
    if not img:
        raise HTTPException(404, "Image not found")
    await db.delete(img)
    return {"message": "Deleted"}
