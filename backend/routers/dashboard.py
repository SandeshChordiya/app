from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from database import get_db
from models import (
    FabricOrder, FabricInventory, FabricAllocation,
    ProductionOrder, CustomerOrder, Shipment, Notification, User
)
from core.deps import get_current_user

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


# ─── Helper KPI Functions ─────────────────────────────────────────────────────

async def _fabric_kpi(db: AsyncSession, org_id: int) -> dict:
    row = (await db.execute(
        select(
            func.count(FabricOrder.id).label("total_orders"),
            func.coalesce(func.sum(FabricOrder.ordered_qty), 0).label("total_ordered"),
            func.coalesce(func.sum(FabricOrder.received_qty), 0).label("total_received"),
        ).where(FabricOrder.org_id == org_id)
    )).first()

    shortage_count = (await db.execute(
        select(func.count(FabricOrder.id)).where(
            FabricOrder.org_id == org_id,
            FabricOrder.received_qty < FabricOrder.ordered_qty,
            FabricOrder.status != "cancelled",
        )
    )).scalar() or 0

    total_ordered = float(row.total_ordered or 0)
    total_received = float(row.total_received or 0)
    return {
        "total_orders": row.total_orders or 0,
        "total_ordered": total_ordered,
        "total_received": total_received,
        "shortage_count": shortage_count,
        "receipt_rate": round((total_received / total_ordered * 100) if total_ordered else 0, 1),
    }


async def _production_kpi(db: AsyncSession, org_id: int) -> dict:
    row = (await db.execute(
        select(
            func.count(ProductionOrder.id).label("total"),
            func.coalesce(func.sum(ProductionOrder.planned_qty), 0).label("planned"),
            func.coalesce(func.sum(ProductionOrder.finished_qty), 0).label("finished"),
            func.coalesce(func.sum(ProductionOrder.cut_qty), 0).label("cut"),
            func.coalesce(func.sum(ProductionOrder.rejected_qty), 0).label("rejected"),
        ).where(ProductionOrder.org_id == org_id)
    )).first()

    active = (await db.execute(
        select(func.count(ProductionOrder.id)).where(
            ProductionOrder.org_id == org_id,
            ProductionOrder.status.in_(["cutting", "sewing", "finishing", "qc"]),
        )
    )).scalar() or 0

    total_cut = float(row.cut or 0)
    total_finished = float(row.finished or 0)
    total_planned = float(row.planned or 0)
    cutting_loss_pct = round(((total_cut - total_finished) / total_cut * 100) if total_cut > 0 else 0, 1)
    completion_rate = round((total_finished / total_planned * 100) if total_planned else 0, 1)

    return {
        "total_orders": row.total or 0,
        "active_orders": active,
        "total_planned": int(row.planned or 0),
        "total_finished": int(row.finished or 0),
        "total_rejected": int(row.rejected or 0),
        "cutting_loss_pct": cutting_loss_pct,
        "completion_rate": completion_rate,
    }


async def _order_kpi(db: AsyncSession, org_id: int) -> dict:
    row = (await db.execute(
        select(
            func.count(CustomerOrder.id).label("total"),
            func.coalesce(func.sum(CustomerOrder.ordered_qty), 0).label("ordered"),
            func.coalesce(func.sum(CustomerOrder.shipped_qty), 0).label("shipped"),
        ).where(CustomerOrder.org_id == org_id)
    )).first()

    pending = (await db.execute(
        select(func.count(CustomerOrder.id)).where(
            CustomerOrder.org_id == org_id,
            CustomerOrder.status.in_(["new", "confirmed", "in_production"]),
        )
    )).scalar() or 0

    total_ordered = float(row.ordered or 0)
    total_shipped = float(row.shipped or 0)
    return {
        "total": row.total or 0,
        "pending": pending,
        "total_ordered_qty": int(row.ordered or 0),
        "total_shipped_qty": int(row.shipped or 0),
        "fulfillment_rate": round((total_shipped / total_ordered * 100) if total_ordered else 0, 1),
    }


async def _shipment_kpi(db: AsyncSession, org_id: int) -> dict:
    total = (await db.execute(select(func.count(Shipment.id)).where(Shipment.org_id == org_id))).scalar() or 0
    in_transit = (await db.execute(select(func.count(Shipment.id)).where(Shipment.org_id == org_id, Shipment.status == "in_transit"))).scalar() or 0
    delivered = (await db.execute(select(func.count(Shipment.id)).where(Shipment.org_id == org_id, Shipment.status == "delivered"))).scalar() or 0
    return {"total": total, "in_transit": in_transit, "delivered": delivered}


async def _alert_kpi(db: AsyncSession, org_id: int, fabric_shortages: int) -> dict:
    unread_alerts = (await db.execute(
        select(func.count(Notification.id)).where(
            Notification.org_id == org_id,
            Notification.is_read.is_(False),
            Notification.type.in_(["warning", "error"]),
        )
    )).scalar() or 0
    return {"count": unread_alerts, "fabric_shortages": fabric_shortages}


# ─── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/kpi")
async def get_kpi(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    org_id = current_user.org_id
    fabric = await _fabric_kpi(db, org_id)
    production = await _production_kpi(db, org_id)
    orders = await _order_kpi(db, org_id)
    shipments = await _shipment_kpi(db, org_id)
    alerts = await _alert_kpi(db, org_id, fabric["shortage_count"])
    return {"fabric": fabric, "production": production, "orders": orders, "shipments": shipments, "alerts": alerts}


@router.get("/fabric-chart")
async def get_fabric_chart(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(FabricOrder).where(FabricOrder.org_id == current_user.org_id)
        .order_by(FabricOrder.created_at.desc()).limit(10)
    )
    return [
        {"name": o.po_number, "ordered": float(o.ordered_qty), "received": float(o.received_qty),
         "shortage": max(0, float(o.ordered_qty) - float(o.received_qty))}
        for o in result.scalars().all()
    ]


@router.get("/production-chart")
async def get_production_chart(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(ProductionOrder).where(ProductionOrder.org_id == current_user.org_id)
        .order_by(ProductionOrder.created_at.desc()).limit(8)
    )
    return [
        {"name": o.order_number, "planned": o.planned_qty, "finished": o.finished_qty,
         "rejected": o.rejected_qty, "status": o.status}
        for o in result.scalars().all()
    ]


@router.get("/order-status-chart")
async def get_order_status_chart(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(CustomerOrder.status, func.count(CustomerOrder.id).label("count"))
        .where(CustomerOrder.org_id == current_user.org_id)
        .group_by(CustomerOrder.status)
    )
    return [{"name": r.status, "value": r.count} for r in result.all()]


@router.get("/shipment-timeline")
async def get_shipment_timeline(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(Shipment).where(Shipment.org_id == current_user.org_id)
        .order_by(Shipment.created_at.desc()).limit(5)
    )
    return [
        {"id": s.id, "number": s.shipment_number, "status": s.status,
         "origin": s.origin_port, "destination": s.destination_port,
         "etd": str(s.etd) if s.etd else None, "eta": str(s.eta) if s.eta else None}
        for s in result.scalars().all()
    ]
