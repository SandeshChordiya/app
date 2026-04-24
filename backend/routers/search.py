from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_

from database import get_db
from models import Fabric, FabricOrder, ProductionOrder, CustomerOrder, Shipment, Style, User
from core.deps import get_current_user

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
async def global_search(
    q: str = Query(..., min_length=2),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    org_id = current_user.org_id
    results = {"styles": [], "fabrics": [], "fabric_orders": [], "production_orders": [], "customer_orders": [], "shipments": []}

    # Styles
    s_res = await db.execute(
        select(Style).where(Style.org_id == org_id, or_(Style.style_number.ilike(f"%{q}%"), Style.name.ilike(f"%{q}%"))).limit(5)
    )
    results["styles"] = [{"id": s.id, "style_number": s.style_number, "name": s.name, "status": s.status, "type": "style", "url": f"/styles/{s.id}"} for s in s_res.scalars().all()]

    # Fabrics
    fab_res = await db.execute(
        select(Fabric).where(Fabric.org_id == org_id, or_(Fabric.name.ilike(f"%{q}%"), Fabric.fabric_code.ilike(f"%{q}%"))).limit(5)
    )
    results["fabrics"] = [{"id": f.id, "code": f.fabric_code, "name": f.name, "type": "fabric", "url": f"/fabrics"} for f in fab_res.scalars().all()]

    # Fabric Orders
    fo_res = await db.execute(
        select(FabricOrder).where(FabricOrder.org_id == org_id, or_(FabricOrder.po_number.ilike(f"%{q}%"), FabricOrder.supplier.ilike(f"%{q}%"))).limit(5)
    )
    results["fabric_orders"] = [{"id": o.id, "po_number": o.po_number, "supplier": o.supplier, "status": o.status, "type": "fabric_order", "url": f"/fabric-orders"} for o in fo_res.scalars().all()]

    # Production Orders
    po_res = await db.execute(
        select(ProductionOrder).where(ProductionOrder.org_id == org_id, ProductionOrder.order_number.ilike(f"%{q}%")).limit(5)
    )
    results["production_orders"] = [{"id": o.id, "order_number": o.order_number, "status": o.status, "type": "production_order", "url": f"/production"} for o in po_res.scalars().all()]

    # Customer Orders
    co_res = await db.execute(
        select(CustomerOrder).where(
            CustomerOrder.org_id == org_id,
            or_(CustomerOrder.order_number.ilike(f"%{q}%"), CustomerOrder.customer_name.ilike(f"%{q}%"))
        ).limit(5)
    )
    results["customer_orders"] = [{"id": o.id, "order_number": o.order_number, "customer": o.customer_name, "status": o.status, "type": "customer_order", "url": f"/customer-orders"} for o in co_res.scalars().all()]

    # Shipments
    ship_res = await db.execute(
        select(Shipment).where(
            Shipment.org_id == org_id,
            or_(Shipment.shipment_number.ilike(f"%{q}%"), Shipment.container_number.ilike(f"%{q}%"))
        ).limit(5)
    )
    results["shipments"] = [{"id": s.id, "shipment_number": s.shipment_number, "status": s.status, "type": "shipment", "url": f"/shipments"} for s in ship_res.scalars().all()]

    total = sum(len(v) for v in results.values())
    return {"query": q, "total": total, "results": results}
