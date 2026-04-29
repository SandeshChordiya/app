from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from database import get_db
from models import StageTemplate, User
from schemas import StageTemplateCreate, StageTemplateUpdate, StageTemplateOut
from core.deps import get_current_user, require_roles

router = APIRouter(prefix="/stage-templates", tags=["stage-templates"])

DEFAULT_GARMENT_TEMPLATE = {
    "template_name": "Garment Workflow",
    "is_default": True,
    "stages": [
        {"name": "Trim Submission",   "order": 1, "is_required": True,  "expected_days": 7},
        {"name": "Label Submission",  "order": 2, "is_required": True,  "expected_days": 7},
        {"name": "1st Fit",           "order": 3, "is_required": True,  "expected_days": 14},
        {"name": "2nd Fit",           "order": 4, "is_required": False, "expected_days": 7},
        {"name": "PP Sample",         "order": 5, "is_required": True,  "expected_days": 14},
        {"name": "Inline Inspection", "order": 6, "is_required": True,  "expected_days": 7},
        {"name": "Final Inspection",  "order": 7, "is_required": True,  "expected_days": 7},
        {"name": "TOP Approval",      "order": 8, "is_required": True,  "expected_days": 5},
    ],
}

DEFAULT_FABRIC_TEMPLATE = {
    "template_name": "Fabric Workflow",
    "is_default": False,
    "stages": [
        {"name": "Fabric Order",      "order": 1, "is_required": True,  "expected_days": 3},
        {"name": "Swatch Approval",   "order": 2, "is_required": True,  "expected_days": 7},
        {"name": "Lab Dip",           "order": 3, "is_required": True,  "expected_days": 14},
        {"name": "Bulk Production",   "order": 4, "is_required": True,  "expected_days": 30},
        {"name": "Fabric Inspection", "order": 5, "is_required": True,  "expected_days": 7},
        {"name": "Fabric Delivery",   "order": 6, "is_required": True,  "expected_days": 7},
    ],
}


@router.get("", response_model=List[StageTemplateOut])
async def list_templates(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(StageTemplate).where(StageTemplate.org_id == current_user.org_id).order_by(StageTemplate.is_default.desc()))
    return result.scalars().all()


@router.post("", response_model=StageTemplateOut)
async def create_template(
    data: StageTemplateCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    tmpl = StageTemplate(org_id=current_user.org_id, **data.model_dump())
    db.add(tmpl)
    await db.flush()
    await db.refresh(tmpl)
    return tmpl


@router.put("/{tmpl_id}", response_model=StageTemplateOut)
async def update_template(
    tmpl_id: int, data: StageTemplateUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    result = await db.execute(select(StageTemplate).where(StageTemplate.id == tmpl_id, StageTemplate.org_id == current_user.org_id))
    tmpl = result.scalar_one_or_none()
    if not tmpl:
        raise HTTPException(404, "Template not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(tmpl, k, v)
    await db.flush()
    await db.refresh(tmpl)
    return tmpl


@router.delete("/{tmpl_id}")
async def delete_template(tmpl_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(require_roles("admin"))):
    result = await db.execute(select(StageTemplate).where(StageTemplate.id == tmpl_id, StageTemplate.org_id == current_user.org_id))
    tmpl = result.scalar_one_or_none()
    if not tmpl:
        raise HTTPException(404, "Not found")
    if tmpl.is_default:
        raise HTTPException(400, "Cannot delete default template")
    await db.delete(tmpl)
    return {"message": "Deleted"}
