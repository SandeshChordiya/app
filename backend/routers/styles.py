from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_
from sqlalchemy.orm import selectinload
from typing import List, Optional

from database import get_db
from models import StyleMaster, StyleCounter, Costing, User
from schemas import StyleCreate, StyleUpdate, StyleOut
from core.deps import get_current_user, require_roles
from core.auth import _add_history

router = APIRouter(prefix="/styles", tags=["styles"])

STYLE_EDITORS = ("admin", "designer", "merchandiser")


async def _generate_style_no(db: AsyncSession, org_id: int, season: str) -> str:
    result = await db.execute(
        select(StyleCounter).where(StyleCounter.org_id == org_id, StyleCounter.season == season)
    )
    counter = result.scalar_one_or_none()
    if not counter:
        counter = StyleCounter(org_id=org_id, season=season, counter=1)
        db.add(counter)
    else:
        counter.counter += 1
    await db.flush()
    return f"LA-{season}-{counter.counter:03d}"


@router.get("", response_model=List[StyleOut])
async def list_styles(
    q: Optional[str] = Query(None),
    customer: Optional[str] = Query(None),
    season: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(30, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(StyleMaster).where(StyleMaster.org_id == current_user.org_id).order_by(StyleMaster.created_at.desc())
    if q:
        stmt = stmt.where(or_(
            StyleMaster.style_no.ilike(f"%{q}%"),
            StyleMaster.style_name.ilike(f"%{q}%"),
            StyleMaster.customer.ilike(f"%{q}%"),
        ))
    if customer:
        stmt = stmt.where(StyleMaster.customer.ilike(f"%{customer}%"))
    if season:
        stmt = stmt.where(StyleMaster.season == season)
    if category:
        stmt = stmt.where(StyleMaster.category == category)
    if status:
        stmt = stmt.where(StyleMaster.status == status)
    stmt = stmt.offset((page - 1) * limit).limit(limit)
    result = await db.execute(stmt)
    return result.scalars().all()


@router.post("", response_model=StyleOut)
async def create_style(
    data: StyleCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*STYLE_EDITORS)),
):
    org_id = current_user.org_id
    season = data.season or "MISC"
    style_no = await _generate_style_no(db, org_id, season)
    style = StyleMaster(style_no=style_no, org_id=org_id, created_by=current_user.id, **data.model_dump())
    db.add(style)
    await db.flush()
    db.add(Costing(style_no=style_no, org_id=org_id))
    await db.flush()
    await db.refresh(style)
    await _add_history(db, style_no=style_no, org_id=org_id, user_id=current_user.id,
                       action=f"Style {style_no} — {data.style_name} created", module="design")
    return style


@router.get("/{style_no}", response_model=StyleOut)
async def get_style(style_no: str, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(StyleMaster).where(StyleMaster.style_no == style_no, StyleMaster.org_id == current_user.org_id))
    style = result.scalar_one_or_none()
    if not style:
        raise HTTPException(404, "Style not found")
    return style


@router.put("/{style_no}", response_model=StyleOut)
async def update_style(
    style_no: str, data: StyleUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*STYLE_EDITORS)),
):
    result = await db.execute(select(StyleMaster).where(StyleMaster.style_no == style_no, StyleMaster.org_id == current_user.org_id))
    style = result.scalar_one_or_none()
    if not style:
        raise HTTPException(404, "Style not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(style, k, v)
    await db.flush()
    await db.refresh(style)
    await _add_history(db, style_no=style_no, org_id=current_user.org_id, user_id=current_user.id,
                       action="Style details updated", module="design")
    return style


@router.delete("/{style_no}")
async def delete_style(style_no: str, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin"))):
    result = await db.execute(select(StyleMaster).where(StyleMaster.style_no == style_no, StyleMaster.org_id == current_user.org_id))
    style = result.scalar_one_or_none()
    if not style:
        raise HTTPException(404, "Style not found")
    await db.delete(style)
    return {"message": "Deleted"}
