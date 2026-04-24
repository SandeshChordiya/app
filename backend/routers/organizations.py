from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from database import get_db
from models import Organization, User
from schemas import OrgCreate, OrgOut
from core.deps import get_current_user, require_roles

router = APIRouter(prefix="/organizations", tags=["organizations"])


@router.get("", response_model=List[OrgOut])
async def list_orgs(db: AsyncSession = Depends(get_db), _: User = Depends(require_roles("admin"))):
    result = await db.execute(select(Organization).order_by(Organization.created_at.desc()))
    return result.scalars().all()


@router.post("", response_model=OrgOut)
async def create_org(data: OrgCreate, db: AsyncSession = Depends(get_db), _: User = Depends(require_roles("admin"))):
    existing = await db.execute(select(Organization).where(Organization.slug == data.slug))
    if existing.scalar_one_or_none():
        raise HTTPException(400, "Slug already taken")
    org = Organization(**data.model_dump())
    db.add(org)
    await db.flush()
    await db.refresh(org)
    return org


@router.get("/me", response_model=OrgOut)
async def get_my_org(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    if not current_user.org_id:
        raise HTTPException(404, "No organization assigned")
    result = await db.execute(select(Organization).where(Organization.id == current_user.org_id))
    org = result.scalar_one_or_none()
    if not org:
        raise HTTPException(404, "Organization not found")
    return org


@router.put("/{org_id}", response_model=OrgOut)
async def update_org(org_id: int, data: OrgCreate, db: AsyncSession = Depends(get_db), _: User = Depends(require_roles("admin"))):
    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org:
        raise HTTPException(404, "Org not found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(org, k, v)
    await db.flush()
    await db.refresh(org)
    return org
