from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import List
from datetime import datetime, timezone

from database import get_db
from models import (
    FabricOrder, FabricReceipt, FabricInventory, FabricAllocation,
    ProductionOrder, CustomerOrder, Shipment, Notification, User
)
from core.deps import get_current_user

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/kpi")
async def get_kpi(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    org_id = current_user.org_id

    # Fabric metrics
    fo_res = await db.execute(
        select(
            func.count(FabricOrder.id).label("total_orders"),
            func.coalesce(func.sum(FabricOrder.ordered_qty), 0).label("total_ordered"),
            func.coalesce(func.sum(FabricOrder.received_qty), 0).label("total_received"),
        ).where(FabricOrder.org_id == org_id)
    )
    fabric_row = fo_res.first()

    # Fabric shortages (orders where received < ordered and status != cancelled)
    shortage_res = await db.execute(
        select(func.count(FabricOrder.id)).where(
            FabricOrder.org_id == org_id,
            FabricOrder.received_qty < FabricOrder.ordered_qty,
            FabricOrder.status != "cancelled"
        )
    )
    fabric_shortage_count = shortage_res.scalar() or 0

    # Production metrics
    po_res = await db.execute(
        select(
            func.count(ProductionOrder.id).label("total"),
            func.coalesce(func.sum(ProductionOrder.planned_qty), 0).label("total_planned"),
            func.coalesce(func.sum(ProductionOrder.finished_qty), 0).label("total_finished"),
            func.coalesce(func.sum(ProductionOrder.cut_qty), 0).label("total_cut"),
            func.coalesce(func.sum(ProductionOrder.rejected_qty), 0).label("total_rejected"),
        ).where(ProductionOrder.org_id == org_id)
    )
    prod_row = po_res.first()

    # Active production orders
    active_prod_res = await db.execute(
        select(func.count(ProductionOrder.id)).where(
            ProductionOrder.org_id == org_id,
            ProductionOrder.status.in_(["cutting", "sewing", "finishing", "qc"])
        )
    )
    active_production = active_prod_res.scalar() or 0

    # Customer order metrics
    co_res = await db.execute(
        select(
            func.count(CustomerOrder.id).label("total"),
            func.coalesce(func.sum(CustomerOrder.ordered_qty), 0).label("total_ordered"),
            func.coalesce(func.sum(CustomerOrder.shipped_qty), 0).label("total_shipped"),
        ).where(CustomerOrder.org_id == org_id)
    )
    order_row = co_res.first()

    # Pending orders
    pending_orders_res = await db.execute(
        select(func.count(CustomerOrder.id)).where(
            CustomerOrder.org_id == org_id,
            CustomerOrder.status.in_(["new", "confirmed", "in_production"])
        )
    )
    pending_orders = pending_orders_res.scalar() or 0

    # Shipment metrics
    ship_res = await db.execute(
        select(
            func.count(Shipment.id).label("total"),
        ).where(Shipment.org_id == org_id)
    )
    ship_total = ship_res.scalar() or 0

    in_transit_res = await db.execute(
        select(func.count(Shipment.id)).where(
            Shipment.org_id == org_id, Shipment.status == "in_transit"
        )
    )
    in_transit = in_transit_res.scalar() or 0

    delivered_res = await db.execute(
        select(func.count(Shipment.id)).where(
            Shipment.org_id == org_id, Shipment.status == "delivered"
        )
    )
    delivered = delivered_res.scalar() or 0

    # Unread notifications (alerts)
    alerts_res = await db.execute(
        select(func.count(Notification.id)).where(
            Notification.org_id == org_id,
            Notification.is_read.is_(False),
            Notification.type.in_(["warning", "error"])
        )
    )
    alert_count = alerts_res.scalar() or 0

    # Cutting loss
    total_cut = float(prod_row.total_cut or 0)
    total_finished = float(prod_row.total_finished or 0)
    cutting_loss_pct = round(((total_cut - total_finished) / total_cut * 100) if total_cut > 0 else 0, 1)

    return {
        "fabric": {
            "total_orders": fabric_row.total_orders or 0,
            "total_ordered": float(fabric_row.total_ordered or 0),
            "total_received": float(fabric_row.total_received or 0),
            "shortage_count": fabric_shortage_count,
            "receipt_rate": round((float(fabric_row.total_received or 0) / float(fabric_row.total_ordered or 1)) * 100, 1),
        },
        "production": {
            "total_orders": prod_row.total or 0,
            "active_orders": active_production,
            "total_planned": int(prod_row.total_planned or 0),
            "total_finished": int(prod_row.total_finished or 0),
            "total_rejected": int(prod_row.total_rejected or 0),
            "cutting_loss_pct": cutting_loss_pct,
            "completion_rate": round((float(prod_row.total_finished or 0) / float(prod_row.total_planned or 1)) * 100, 1),
        },
        "orders": {
            "total": order_row.total or 0,
            "pending": pending_orders,
            "total_ordered_qty": int(order_row.total_ordered or 0),
            "total_shipped_qty": int(order_row.total_shipped or 0),
            "fulfillment_rate": round((float(order_row.total_shipped or 0) / float(order_row.total_ordered or 1)) * 100, 1),
        },
        "shipments": {
            "total": ship_total,
            "in_transit": in_transit,
            "delivered": delivered,
        },
        "alerts": {
            "count": alert_count,
            "fabric_shortages": fabric_shortage_count,
        }
    }


@router.get("/fabric-chart")
async def get_fabric_chart(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Returns fabric orders data for bar chart"""
    org_id = current_user.org_id
    result = await db.execute(
        select(FabricOrder).where(FabricOrder.org_id == org_id).order_by(FabricOrder.created_at.desc()).limit(10)
    )
    orders = result.scalars().all()
    return [
        {
            "name": o.po_number,
            "ordered": float(o.ordered_qty),
            "received": float(o.received_qty),
            "shortage": max(0, float(o.ordered_qty) - float(o.received_qty)),
        }
        for o in orders
    ]


@router.get("/production-chart")
async def get_production_chart(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Returns production data for bar chart"""
    org_id = current_user.org_id
    result = await db.execute(
        select(ProductionOrder).where(ProductionOrder.org_id == org_id).order_by(ProductionOrder.created_at.desc()).limit(8)
    )
    orders = result.scalars().all()
    return [
        {
            "name": o.order_number,
            "planned": o.planned_qty,
            "finished": o.finished_qty,
            "rejected": o.rejected_qty,
            "status": o.status,
        }
        for o in orders
    ]


@router.get("/order-status-chart")
async def get_order_status_chart(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Returns order status breakdown for donut chart"""
    org_id = current_user.org_id
    result = await db.execute(
        select(CustomerOrder.status, func.count(CustomerOrder.id).label("count"))
        .where(CustomerOrder.org_id == org_id)
        .group_by(CustomerOrder.status)
    )
    rows = result.all()
    return [{"name": r.status, "value": r.count} for r in rows]


@router.get("/shipment-timeline")
async def get_shipment_timeline(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Returns recent shipments for timeline"""
    org_id = current_user.org_id
    result = await db.execute(
        select(Shipment).where(Shipment.org_id == org_id).order_by(Shipment.created_at.desc()).limit(5)
    )
    shipments = result.scalars().all()
    return [
        {
            "id": s.id,
            "number": s.shipment_number,
            "status": s.status,
            "origin": s.origin_port,
            "destination": s.destination_port,
            "etd": str(s.etd) if s.etd else None,
            "eta": str(s.eta) if s.eta else None,
        }
        for s in shipments
    ]
