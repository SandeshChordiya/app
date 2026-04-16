from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from database import get_db
from models import Costing, VendorQuote, User
from schemas import CostingUpdate, CostingOut, VendorQuoteCreate, VendorQuoteUpdate, VendorQuoteOut
from core.deps import get_current_user, require_roles, log_activity

router = APIRouter(tags=["costing"])


@router.get("/styles/{style_id}/costing", response_model=CostingOut)
async def get_costing(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(Costing).where(Costing.style_id == style_id))
    costing = result.scalar_one_or_none()
    if not costing:
        costing = Costing(style_id=style_id)
        db.add(costing)
        await db.flush()
        await db.refresh(costing)
    return costing


@router.put("/styles/{style_id}/costing", response_model=CostingOut)
async def update_costing(
    style_id: int, data: CostingUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    result = await db.execute(select(Costing).where(Costing.style_id == style_id))
    costing = result.scalar_one_or_none()
    if not costing:
        costing = Costing(style_id=style_id)
        db.add(costing)
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(costing, k, v)
    await db.flush()
    await db.refresh(costing)
    await log_activity(db, current_user.id, "UPDATE", "costing", costing.id, style_id)
    return costing


@router.get("/styles/{style_id}/quotes", response_model=List[VendorQuoteOut])
async def get_quotes(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(VendorQuote).where(VendorQuote.style_id == style_id).order_by(VendorQuote.created_at.desc()))
    return result.scalars().all()


@router.post("/styles/{style_id}/quotes", response_model=VendorQuoteOut)
async def create_quote(
    style_id: int, data: VendorQuoteCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    quote = VendorQuote(style_id=style_id, **data.model_dump())
    db.add(quote)
    await db.flush()
    await db.refresh(quote)
    await log_activity(db, current_user.id, "CREATE", "vendor_quote", quote.id, style_id)
    return quote


@router.put("/styles/{style_id}/quotes/{quote_id}", response_model=VendorQuoteOut)
async def update_quote(
    style_id: int, quote_id: int, data: VendorQuoteUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    result = await db.execute(select(VendorQuote).where(VendorQuote.id == quote_id, VendorQuote.style_id == style_id))
    quote = result.scalar_one_or_none()
    if not quote:
        raise HTTPException(404, "Quote not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(quote, k, v)
    await db.flush()
    await db.refresh(quote)
    return quote


@router.delete("/styles/{style_id}/quotes/{quote_id}")
async def delete_quote(
    style_id: int, quote_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    result = await db.execute(select(VendorQuote).where(VendorQuote.id == quote_id, VendorQuote.style_id == style_id))
    quote = result.scalar_one_or_none()
    if not quote:
        raise HTTPException(404, "Quote not found")
    await db.delete(quote)
    return {"message": "Deleted"}
