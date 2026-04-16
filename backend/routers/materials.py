from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from database import get_db
from models import Material, User
from schemas import MaterialCreate, MaterialUpdate, MaterialOut
from core.deps import get_current_user, require_roles, log_activity

router = APIRouter(tags=["materials"])


@router.get("/styles/{style_id}/materials", response_model=List[MaterialOut])
async def get_materials(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(Material).where(Material.style_id == style_id).order_by(Material.created_at))
    return result.scalars().all()


@router.post("/styles/{style_id}/materials", response_model=MaterialOut)
async def create_material(
    style_id: int, data: MaterialCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    mat = Material(style_id=style_id, **data.model_dump())
    db.add(mat)
    await db.flush()
    await db.refresh(mat)
    await log_activity(db, current_user.id, "CREATE", "material", mat.id, style_id, new_values={"name": mat.name, "type": mat.type})
    return mat


@router.put("/styles/{style_id}/materials/{mat_id}", response_model=MaterialOut)
async def update_material(
    style_id: int, mat_id: int, data: MaterialUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    result = await db.execute(select(Material).where(Material.id == mat_id, Material.style_id == style_id))
    mat = result.scalar_one_or_none()
    if not mat:
        raise HTTPException(404, "Material not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(mat, k, v)
    await db.flush()
    await db.refresh(mat)
    await log_activity(db, current_user.id, "UPDATE", "material", mat.id, style_id)
    return mat


@router.delete("/styles/{style_id}/materials/{mat_id}")
async def delete_material(
    style_id: int, mat_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles("admin", "designer", "merchandiser"))
):
    result = await db.execute(select(Material).where(Material.id == mat_id, Material.style_id == style_id))
    mat = result.scalar_one_or_none()
    if not mat:
        raise HTTPException(404, "Material not found")
    await log_activity(db, current_user.id, "DELETE", "material", mat.id, style_id)
    await db.delete(mat)
    return {"message": "Deleted"}
