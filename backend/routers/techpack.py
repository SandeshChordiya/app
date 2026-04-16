from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from database import get_db
from models import TechPack, BomItem, User
from schemas import TechPackUpdate, TechPackOut, BomItemCreate, BomItemOut
from core.deps import get_current_user, require_roles, log_activity

router = APIRouter(tags=["techpack"])


@router.get("/styles/{style_id}/techpack", response_model=TechPackOut)
async def get_techpack(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(TechPack).where(TechPack.style_id == style_id))
    tp = result.scalar_one_or_none()
    if not tp:
        # Auto-create if missing
        tp = TechPack(style_id=style_id)
        db.add(tp)
        await db.flush()
        await db.refresh(tp)
    return tp


@router.put("/styles/{style_id}/techpack", response_model=TechPackOut)
async def update_techpack(
    style_id: int, data: TechPackUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    result = await db.execute(select(TechPack).where(TechPack.style_id == style_id))
    tp = result.scalar_one_or_none()
    if not tp:
        tp = TechPack(style_id=style_id)
        db.add(tp)
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(tp, k, v)
    await db.flush()
    await db.refresh(tp)
    await log_activity(db, current_user.id, "UPDATE", "tech_pack", tp.id, style_id)
    return tp


@router.get("/styles/{style_id}/bom", response_model=List[BomItemOut])
async def get_bom(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(BomItem).where(BomItem.style_id == style_id))
    return result.scalars().all()


@router.post("/styles/{style_id}/bom", response_model=BomItemOut)
async def add_bom_item(
    style_id: int, data: BomItemCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    item = BomItem(style_id=style_id, **data.model_dump())
    db.add(item)
    await db.flush()
    await db.refresh(item)
    await log_activity(db, current_user.id, "CREATE", "bom_item", item.id, style_id)
    return item


@router.put("/styles/{style_id}/bom/{item_id}", response_model=BomItemOut)
async def update_bom_item(
    style_id: int, item_id: int, data: BomItemCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    result = await db.execute(select(BomItem).where(BomItem.id == item_id, BomItem.style_id == style_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "BOM item not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(item, k, v)
    await db.flush()
    await db.refresh(item)
    return item


@router.delete("/styles/{style_id}/bom/{item_id}")
async def delete_bom_item(
    style_id: int, item_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    result = await db.execute(select(BomItem).where(BomItem.id == item_id, BomItem.style_id == style_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "BOM item not found")
    await db.delete(item)
    return {"message": "Deleted"}
