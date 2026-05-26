"""Style Variants — Colors, Sizes, and auto-derived SKUs.

SKU format: {style_no}-{color_code}-{size_code}, e.g. LA-SS26-001-BLK-M.

Design intent
-------------
- Colors and sizes are independent dimensions managed per style.
- SKUs are auto-generated as the *cartesian product* whenever a new color
  or size is added. Adding a color → creates one SKU per existing size;
  adding a size → creates one SKU per existing color.
- SKUs are the atomic unit used by sales orders, inventory, and packing lists.
- We DO NOT delete historical SKUs when colors/sizes are deactivated; status
  is flipped instead. This keeps inventory & sales traceability intact.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List

from database import get_db
from models import StyleColor, StyleSize, StyleSku, StyleMaster, User
from schemas import (
    StyleColorCreate, StyleColorUpdate, StyleColorOut,
    StyleSizeCreate, StyleSizeUpdate, StyleSizeOut,
    StyleSkuOut, StyleSkuUpdate,
)
from core.deps import get_current_user, require_roles
from core.auth import _add_history

router = APIRouter(tags=["variants"])

VARIANT_EDITORS = ("admin", "designer", "merchandiser")


async def _ensure_style(db: AsyncSession, style_no: str, org_id: int) -> StyleMaster:
    res = await db.execute(
        select(StyleMaster).where(StyleMaster.style_no == style_no, StyleMaster.org_id == org_id)
    )
    style = res.scalar_one_or_none()
    if not style:
        raise HTTPException(404, "Style not found")
    return style


def _make_sku_code(style_no: str, color_code: str, size_code: str) -> str:
    return f"{style_no}-{color_code.upper()}-{size_code.upper()}"


async def _materialize_skus(
    db: AsyncSession, *, style_no: str, org_id: int,
    color: StyleColor | None = None, size: StyleSize | None = None,
) -> int:
    """Create the cartesian-product SKUs that don't yet exist.

    Called whenever a color or size is added. If both `color` and `size` are
    None, regenerates ALL missing combinations for the style.
    Returns the count of SKUs created.
    """
    colors_q = select(StyleColor).where(StyleColor.style_no == style_no)
    if color is not None:
        colors_q = colors_q.where(StyleColor.id == color.id)
    sizes_q = select(StyleSize).where(StyleSize.style_no == style_no)
    if size is not None:
        sizes_q = sizes_q.where(StyleSize.id == size.id)

    colors = (await db.execute(colors_q)).scalars().all()
    sizes = (await db.execute(sizes_q)).scalars().all()

    if not colors or not sizes:
        return 0

    # Fetch all existing SKUs for this style once — avoid N+1
    existing_pairs = {
        (s.color_id, s.size_id)
        for s in (await db.execute(
            select(StyleSku).where(StyleSku.style_no == style_no)
        )).scalars()
    }

    created = 0
    for c in colors:
        for s in sizes:
            if (c.id, s.id) in existing_pairs:
                continue
            db.add(StyleSku(
                org_id=org_id, style_no=style_no,
                color_id=c.id, size_id=s.id,
                sku_code=_make_sku_code(style_no, c.color_code, s.size_code),
                status="active",
            ))
            created += 1
    if created:
        await db.flush()
    return created


# ─── Colors ───────────────────────────────────────────────────────────────────

@router.get("/styles/{style_no}/colors", response_model=List[StyleColorOut])
async def list_colors(
    style_no: str, db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _ensure_style(db, style_no, current_user.org_id)
    res = await db.execute(
        select(StyleColor).where(StyleColor.style_no == style_no)
        .order_by(StyleColor.sort_order, StyleColor.color_code)
    )
    return res.scalars().all()


@router.post("/styles/{style_no}/colors", response_model=StyleColorOut)
async def add_color(
    style_no: str, data: StyleColorCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*VARIANT_EDITORS)),
):
    await _ensure_style(db, style_no, current_user.org_id)
    # Reject duplicates explicitly so client gets a 400 instead of 500
    dup = (await db.execute(
        select(StyleColor).where(
            StyleColor.style_no == style_no, StyleColor.color_code == data.color_code,
        )
    )).scalar_one_or_none()
    if dup:
        raise HTTPException(400, f"Color code '{data.color_code}' already exists for this style")
    color = StyleColor(org_id=current_user.org_id, style_no=style_no, **data.model_dump())
    db.add(color)
    await db.flush()
    await db.refresh(color)
    sku_count = await _materialize_skus(
        db, style_no=style_no, org_id=current_user.org_id, color=color,
    )
    await _add_history(
        db, style_no=style_no, org_id=current_user.org_id, user_id=current_user.id,
        action=f"Color added: {data.color_code} — {data.color_name} (+{sku_count} SKUs)",
        module="design",
    )
    return color


@router.put("/colors/{color_id}", response_model=StyleColorOut)
async def update_color(
    color_id: int, data: StyleColorUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*VARIANT_EDITORS)),
):
    res = await db.execute(
        select(StyleColor).where(StyleColor.id == color_id, StyleColor.org_id == current_user.org_id)
    )
    color = res.scalar_one_or_none()
    if not color:
        raise HTTPException(404, "Color not found")
    # Reject rename collisions — POST blocks dup creates, PUT must do the same
    if data.color_code and data.color_code != color.color_code:
        clash = (await db.execute(
            select(StyleColor).where(
                StyleColor.style_no == color.style_no,
                StyleColor.color_code == data.color_code,
                StyleColor.id != color.id,
            )
        )).scalar_one_or_none()
        if clash:
            raise HTTPException(400, f"Color code '{data.color_code}' already exists for this style")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(color, k, v)
    await db.flush()
    await db.refresh(color)
    return color


@router.delete("/colors/{color_id}")
async def delete_color(
    color_id: int, db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*VARIANT_EDITORS)),
):
    res = await db.execute(
        select(StyleColor).where(StyleColor.id == color_id, StyleColor.org_id == current_user.org_id)
    )
    color = res.scalar_one_or_none()
    if not color:
        raise HTTPException(404, "Color not found")
    # Cascade-delete SKUs for this color (no inventory wiring yet so safe)
    skus = (await db.execute(select(StyleSku).where(StyleSku.color_id == color_id))).scalars().all()
    for s in skus:
        await db.delete(s)
    await db.delete(color)
    return {"message": "Deleted", "skus_removed": len(skus)}


# ─── Sizes ────────────────────────────────────────────────────────────────────

@router.get("/styles/{style_no}/sizes", response_model=List[StyleSizeOut])
async def list_sizes(
    style_no: str, db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _ensure_style(db, style_no, current_user.org_id)
    res = await db.execute(
        select(StyleSize).where(StyleSize.style_no == style_no)
        .order_by(StyleSize.sort_order, StyleSize.size_code)
    )
    return res.scalars().all()


@router.post("/styles/{style_no}/sizes", response_model=StyleSizeOut)
async def add_size(
    style_no: str, data: StyleSizeCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*VARIANT_EDITORS)),
):
    await _ensure_style(db, style_no, current_user.org_id)
    dup = (await db.execute(
        select(StyleSize).where(
            StyleSize.style_no == style_no, StyleSize.size_code == data.size_code,
        )
    )).scalar_one_or_none()
    if dup:
        raise HTTPException(400, f"Size code '{data.size_code}' already exists for this style")
    size = StyleSize(org_id=current_user.org_id, style_no=style_no, **data.model_dump())
    db.add(size)
    await db.flush()
    await db.refresh(size)
    sku_count = await _materialize_skus(
        db, style_no=style_no, org_id=current_user.org_id, size=size,
    )
    await _add_history(
        db, style_no=style_no, org_id=current_user.org_id, user_id=current_user.id,
        action=f"Size added: {data.size_code} (+{sku_count} SKUs)",
        module="design",
    )
    return size


@router.put("/sizes/{size_id}", response_model=StyleSizeOut)
async def update_size(
    size_id: int, data: StyleSizeUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*VARIANT_EDITORS)),
):
    res = await db.execute(
        select(StyleSize).where(StyleSize.id == size_id, StyleSize.org_id == current_user.org_id)
    )
    size = res.scalar_one_or_none()
    if not size:
        raise HTTPException(404, "Size not found")
    if data.size_code and data.size_code != size.size_code:
        clash = (await db.execute(
            select(StyleSize).where(
                StyleSize.style_no == size.style_no,
                StyleSize.size_code == data.size_code,
                StyleSize.id != size.id,
            )
        )).scalar_one_or_none()
        if clash:
            raise HTTPException(400, f"Size code '{data.size_code}' already exists for this style")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(size, k, v)
    await db.flush()
    await db.refresh(size)
    return size


@router.delete("/sizes/{size_id}")
async def delete_size(
    size_id: int, db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*VARIANT_EDITORS)),
):
    res = await db.execute(
        select(StyleSize).where(StyleSize.id == size_id, StyleSize.org_id == current_user.org_id)
    )
    size = res.scalar_one_or_none()
    if not size:
        raise HTTPException(404, "Size not found")
    skus = (await db.execute(select(StyleSku).where(StyleSku.size_id == size_id))).scalars().all()
    for s in skus:
        await db.delete(s)
    await db.delete(size)
    return {"message": "Deleted", "skus_removed": len(skus)}


# ─── SKUs ─────────────────────────────────────────────────────────────────────

@router.get("/styles/{style_no}/skus", response_model=List[StyleSkuOut])
async def list_skus(
    style_no: str, db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _ensure_style(db, style_no, current_user.org_id)
    res = await db.execute(
        select(StyleSku)
        .where(StyleSku.style_no == style_no)
        .options(selectinload(StyleSku.color), selectinload(StyleSku.size))
        .order_by(StyleSku.sku_code)
    )
    return res.scalars().all()


@router.post("/styles/{style_no}/skus/regenerate", response_model=List[StyleSkuOut])
async def regenerate_skus(
    style_no: str, db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*VARIANT_EDITORS)),
):
    """Regenerate missing SKUs for ALL color × size combinations.
    Useful if a color/size was added before this matrix system existed.
    """
    await _ensure_style(db, style_no, current_user.org_id)
    count = await _materialize_skus(db, style_no=style_no, org_id=current_user.org_id)
    res = await db.execute(
        select(StyleSku).where(StyleSku.style_no == style_no)
        .options(selectinload(StyleSku.color), selectinload(StyleSku.size))
        .order_by(StyleSku.sku_code)
    )
    if count:
        await _add_history(
            db, style_no=style_no, org_id=current_user.org_id, user_id=current_user.id,
            action=f"Regenerated SKUs (+{count})", module="design",
        )
    return res.scalars().all()


@router.put("/skus/{sku_id}", response_model=StyleSkuOut)
async def update_sku(
    sku_id: int, data: StyleSkuUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*VARIANT_EDITORS)),
):
    res = await db.execute(
        select(StyleSku).where(StyleSku.id == sku_id, StyleSku.org_id == current_user.org_id)
        .options(selectinload(StyleSku.color), selectinload(StyleSku.size))
    )
    sku = res.scalar_one_or_none()
    if not sku:
        raise HTTPException(404, "SKU not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(sku, k, v)
    await db.flush()
    await db.refresh(sku)
    return sku
