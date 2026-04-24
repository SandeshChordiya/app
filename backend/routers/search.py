from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_

from database import get_db
from models import Fabric, FabricOrder, ProductionOrder, CustomerOrder, Shipment, Style, User
from core.deps import get_current_user

router = APIRouter(prefix="/search", tags=["search"])


# ─── Per-entity search helpers ────────────────────────────────────────────────

async def _search_styles(db: AsyncSession, org_id: int, q: str) -> list:
    res = await db.execute(
        select(Style).where(Style.org_id == org_id, or_(
            Style.style_number.ilike(f"%{q}%"), Style.name.ilike(f"%{q}%")
        )).limit(5)
    )
    return [{"id": s.id, "style_number": s.style_number, "name": s.name, "status": s.status,
             "type": "style", "url": f"/styles/{s.id}"} for s in res.scalars().all()]


async def _search_fabrics(db: AsyncSession, org_id: int, q: str) -> list:
    res = await db.execute(
        select(Fabric).where(Fabric.org_id == org_id, or_(
            Fabric.name.ilike(f"%{q}%"), Fabric.fabric_code.ilike(f"%{q}%")
        )).limit(5)
    )
    return [{"id": f.id, "code": f.fabric_code, "name": f.name, "type": "fabric", "url": "/fabrics"}
            for f in res.scalars().all()]


async def _search_fabric_orders(db: AsyncSession, org_id: int, q: str) -> list:
    res = await db.execute(
        select(FabricOrder).where(FabricOrder.org_id == org_id, or_(
            FabricOrder.po_number.ilike(f"%{q}%"), FabricOrder.supplier.ilike(f"%{q}%")
        )).limit(5)
    )
    return [{"id": o.id, "po_number": o.po_number, "supplier": o.supplier, "status": o.status,
             "type": "fabric_order", "url": "/fabric-orders"} for o in res.scalars().all()]


async def _search_production_orders(db: AsyncSession, org_id: int, q: str) -> list:
    res = await db.execute(
        select(ProductionOrder).where(
            ProductionOrder.org_id == org_id, ProductionOrder.order_number.ilike(f"%{q}%")
        ).limit(5)
    )
    return [{"id": o.id, "order_number": o.order_number, "status": o.status,
             "type": "production_order", "url": "/production"} for o in res.scalars().all()]


async def _search_customer_orders(db: AsyncSession, org_id: int, q: str) -> list:
    res = await db.execute(
        select(CustomerOrder).where(CustomerOrder.org_id == org_id, or_(
            CustomerOrder.order_number.ilike(f"%{q}%"),
            CustomerOrder.customer_name.ilike(f"%{q}%"),
        )).limit(5)
    )
    return [{"id": o.id, "order_number": o.order_number, "customer": o.customer_name, "status": o.status,
             "type": "customer_order", "url": "/customer-orders"} for o in res.scalars().all()]


async def _search_shipments(db: AsyncSession, org_id: int, q: str) -> list:
    res = await db.execute(
        select(Shipment).where(Shipment.org_id == org_id, or_(
            Shipment.shipment_number.ilike(f"%{q}%"),
            Shipment.container_number.ilike(f"%{q}%"),
        )).limit(5)
    )
    return [{"id": s.id, "shipment_number": s.shipment_number, "status": s.status,
             "type": "shipment", "url": "/shipments"} for s in res.scalars().all()]


# ─── Main search endpoint ─────────────────────────────────────────────────────

@router.get("")
async def global_search(
    q: str = Query(..., min_length=2),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    org_id = current_user.org_id
    results = {
        "styles": await _search_styles(db, org_id, q),
        "fabrics": await _search_fabrics(db, org_id, q),
        "fabric_orders": await _search_fabric_orders(db, org_id, q),
        "production_orders": await _search_production_orders(db, org_id, q),
        "customer_orders": await _search_customer_orders(db, org_id, q),
        "shipments": await _search_shipments(db, org_id, q),
    }
    total = sum(len(v) for v in results.values())
    return {"query": q, "total": total, "results": results}
