from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from database import get_db
from models import BomItem, User
from schemas import BomItemCreate, BomItemUpdate, BomItemOut
from core.deps import get_current_user, require_roles
from core.auth import _add_history

router = APIRouter(tags=["bom"])

BOM_EDITORS = ("admin", "designer", "merchandiser")


@router.get("/styles/{style_no}/bom", response_model=List[BomItemOut])
async def get_bom(style_no: str, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(BomItem).where(BomItem.style_no == style_no).order_by(BomItem.item_type, BomItem.created_at))
    return result.scalars().all()


@router.post("/styles/{style_no}/bom", response_model=BomItemOut)
async def add_bom_item(
    style_no: str, data: BomItemCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*BOM_EDITORS)),
):
    item = BomItem(style_no=style_no, org_id=current_user.org_id, **data.model_dump())
    db.add(item)
    await db.flush()
    await db.refresh(item)
    await _add_history(db, style_no=style_no, org_id=current_user.org_id, user_id=current_user.id,
                       action=f"BOM item added: {data.item_name}", module="bom")
    return item


@router.put("/bom/{item_id}", response_model=BomItemOut)
async def update_bom_item(
    item_id: int, data: BomItemUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*BOM_EDITORS)),
):
    result = await db.execute(select(BomItem).where(BomItem.id == item_id, BomItem.org_id == current_user.org_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "BOM item not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(item, k, v)
    await db.flush()
    await db.refresh(item)
    await _add_history(db, style_no=item.style_no, org_id=current_user.org_id, user_id=current_user.id,
                       action=f"BOM item updated: {item.item_name} → status: {item.status}", module="bom")
    return item


@router.delete("/bom/{item_id}")
async def delete_bom_item(
    item_id: int, db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*BOM_EDITORS)),
):
    result = await db.execute(select(BomItem).where(BomItem.id == item_id, BomItem.org_id == current_user.org_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(404, "BOM item not found")
    await db.delete(item)
    return {"message": "Deleted"}
