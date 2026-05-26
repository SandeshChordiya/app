"""Style Measurements — Point-of-Measure (POM) tech-pack chart.

One `StyleMeasurement` row = one POM (e.g. CHEST, WAIST), with a JSON
`values` map keyed by `size_code`. Tolerances are tracked as +/- numerics
in the same unit (cm or inch). Sort_order drives display order.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from database import get_db
from models import StyleMeasurement, StyleMaster, User
from schemas import StyleMeasurementCreate, StyleMeasurementUpdate, StyleMeasurementOut
from core.deps import get_current_user, require_roles
from core.auth import _add_history

router = APIRouter(tags=["measurements"])

MEASUREMENT_EDITORS = ("admin", "designer", "merchandiser", "pattern_maker")


async def _ensure_style(db: AsyncSession, style_no: str, org_id: int) -> StyleMaster:
    res = await db.execute(
        select(StyleMaster).where(StyleMaster.style_no == style_no, StyleMaster.org_id == org_id)
    )
    style = res.scalar_one_or_none()
    if not style:
        raise HTTPException(404, "Style not found")
    return style


@router.get("/styles/{style_no}/measurements", response_model=List[StyleMeasurementOut])
async def list_measurements(
    style_no: str, db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await _ensure_style(db, style_no, current_user.org_id)
    res = await db.execute(
        select(StyleMeasurement).where(StyleMeasurement.style_no == style_no)
        .order_by(StyleMeasurement.sort_order, StyleMeasurement.pom_code)
    )
    return res.scalars().all()


@router.post("/styles/{style_no}/measurements", response_model=StyleMeasurementOut)
async def add_measurement(
    style_no: str, data: StyleMeasurementCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*MEASUREMENT_EDITORS)),
):
    await _ensure_style(db, style_no, current_user.org_id)
    dup = (await db.execute(
        select(StyleMeasurement).where(
            StyleMeasurement.style_no == style_no,
            StyleMeasurement.pom_code == data.pom_code,
        )
    )).scalar_one_or_none()
    if dup:
        raise HTTPException(400, f"POM code '{data.pom_code}' already exists for this style")
    m = StyleMeasurement(org_id=current_user.org_id, style_no=style_no, **data.model_dump())
    db.add(m)
    await db.flush()
    await db.refresh(m)
    await _add_history(
        db, style_no=style_no, org_id=current_user.org_id, user_id=current_user.id,
        action=f"Measurement added: {data.pom_code} — {data.pom_name}",
        module="design",
    )
    return m


@router.put("/measurements/{measurement_id}", response_model=StyleMeasurementOut)
async def update_measurement(
    measurement_id: int, data: StyleMeasurementUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*MEASUREMENT_EDITORS)),
):
    res = await db.execute(
        select(StyleMeasurement).where(
            StyleMeasurement.id == measurement_id,
            StyleMeasurement.org_id == current_user.org_id,
        )
    )
    m = res.scalar_one_or_none()
    if not m:
        raise HTTPException(404, "Measurement not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(m, k, v)
    await db.flush()
    await db.refresh(m)
    return m


@router.delete("/measurements/{measurement_id}")
async def delete_measurement(
    measurement_id: int, db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*MEASUREMENT_EDITORS)),
):
    res = await db.execute(
        select(StyleMeasurement).where(
            StyleMeasurement.id == measurement_id,
            StyleMeasurement.org_id == current_user.org_id,
        )
    )
    m = res.scalar_one_or_none()
    if not m:
        raise HTTPException(404, "Measurement not found")
    await db.delete(m)
    return {"message": "Deleted"}
