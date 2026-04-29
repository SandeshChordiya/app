from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from database import get_db
from models import Costing, User
from schemas import CostingUpdate, CostingOut
from core.deps import get_current_user, require_roles
from core.auth import _add_history

router = APIRouter(tags=["costing"])

COSTING_EDITORS = ("admin", "merchandiser")


def _compute_total(*values) -> float:
    return sum(float(v) for v in values if v is not None)


@router.get("/styles/{style_no}/costing", response_model=CostingOut)
async def get_costing(style_no: str, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(Costing).where(Costing.style_no == style_no))
    costing = result.scalar_one_or_none()
    if not costing:
        raise HTTPException(404, "Costing not found")
    return costing


@router.put("/styles/{style_no}/costing", response_model=CostingOut)
async def update_costing(
    style_no: str, data: CostingUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*COSTING_EDITORS)),
):
    result = await db.execute(select(Costing).where(Costing.style_no == style_no))
    costing = result.scalar_one_or_none()
    if not costing:
        costing = Costing(style_no=style_no, org_id=current_user.org_id)
        db.add(costing)
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(costing, k, v)
    costing.total_cost = _compute_total(costing.fabric_cost, costing.trim_cost, costing.labor_cost, costing.overhead_cost)
    await db.flush()
    await db.refresh(costing)
    await _add_history(db, style_no=style_no, org_id=current_user.org_id, user_id=current_user.id,
                       action=f"Costing updated — Total: {costing.total_cost:.2f} {costing.currency}", module="costing")
    return costing
