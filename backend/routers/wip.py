"""WIP Reporting Engine — Garment & Fabric WIP with Excel export."""
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List, Optional
from datetime import date, datetime, timezone
import io

from database import get_db
from models import Order, ProductionTracking, StyleMaster, User
from core.deps import get_current_user

router = APIRouter(prefix="/reports", tags=["reports"])


def _calc_status(order: Order, stages: list) -> tuple[str, Optional[int]]:
    """Calculate On Track / At Risk / Delayed + days to ship."""
    today = date.today()
    days_to_ship = None
    if order.planned_ship_date:
        days_to_ship = (order.planned_ship_date - today).days

    delayed_stages = sum(1 for s in stages if s.status == "delayed")
    pending_critical = [s for s in stages if s.status == "pending" and s.planned_date and s.planned_date < today]

    if days_to_ship is not None and days_to_ship < 0:
        return "Delayed", days_to_ship
    if delayed_stages >= 2 or len(pending_critical) >= 2:
        return "Delayed", days_to_ship
    if delayed_stages == 1 or len(pending_critical) == 1 or (days_to_ship is not None and days_to_ship < 14):
        return "At Risk", days_to_ship
    return "On Track", days_to_ship


async def _build_wip_rows(db: AsyncSession, org_id: int, customer: Optional[str]) -> List[dict]:
    stmt = (select(Order)
            .where(Order.org_id == org_id, Order.status.not_in(["cancelled", "delivered"]))
            .options(selectinload(Order.style), selectinload(Order.tracking))
            .order_by(Order.customer, Order.planned_ship_date.asc().nulls_last()))
    if customer:
        stmt = stmt.where(Order.customer.ilike(f"%{customer}%"))
    result = await db.execute(stmt)
    orders = result.scalars().all()

    rows = []
    for o in orders:
        stages = sorted(o.tracking, key=lambda s: s.stage_order)
        overall_status, days_to_ship = _calc_status(o, stages)
        rows.append({
            "order_id": o.order_id,
            "style_no": o.style_no,
            "style_name": o.style.style_name if o.style else "",
            "customer": o.customer,
            "order_date": o.order_date,
            "planned_ship_date": o.planned_ship_date,
            "ex_factory_date": o.ex_factory_date,
            "destination": o.destination,
            "quantity": o.quantity,
            "overall_status": overall_status,
            "days_to_ship": days_to_ship,
            "stages": [{"stage_name": s.stage_name, "stage_order": s.stage_order, "status": s.status,
                        "submission_date": s.submission_date, "approval_date": s.approval_date,
                        "planned_date": s.planned_date, "remarks": s.remarks} for s in stages],
        })
    return rows


def _group_by_customer(rows: List[dict]) -> List[dict]:
    groups = {}
    for row in rows:
        c = row["customer"]
        if c not in groups:
            groups[c] = {"customer": c, "orders": [], "total_orders": 0, "delayed": 0, "at_risk": 0, "on_track": 0}
        groups[c]["orders"].append(row)
        groups[c]["total_orders"] += 1
        groups[c][row["overall_status"].lower().replace(" ", "_")] += 1
    return list(groups.values())


@router.get("/wip/garment")
async def garment_wip(
    customer: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = await _build_wip_rows(db, current_user.org_id, customer)
    return _group_by_customer(rows)


@router.get("/wip/garment/export")
async def garment_wip_excel(
    customer: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = await _build_wip_rows(db, current_user.org_id, customer)
    excel_bytes = _build_excel(rows)
    filename = f"garment_wip_{date.today().isoformat()}.xlsx"
    return StreamingResponse(
        io.BytesIO(excel_bytes),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


def _build_excel(rows: List[dict]) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import PatternFill, Font, Alignment, Border, Side
    from openpyxl.utils import get_column_letter

    STATUS_FILLS = {
        "On Track": PatternFill("solid", fgColor="D1FAE5"),
        "At Risk":  PatternFill("solid", fgColor="FEF3C7"),
        "Delayed":  PatternFill("solid", fgColor="FEE2E2"),
        "pending":  PatternFill("solid", fgColor="F4F4F5"),
        "submitted": PatternFill("solid", fgColor="DBEAFE"),
        "approved":  PatternFill("solid", fgColor="D1FAE5"),
        "in_progress": PatternFill("solid", fgColor="FEF3C7"),
        "completed": PatternFill("solid", fgColor="D1FAE5"),
        "delayed":   PatternFill("solid", fgColor="FEE2E2"),
    }
    HEADER_FILL = PatternFill("solid", fgColor="09090B")
    HEADER_FONT = Font(bold=True, color="FFFFFF", size=9)
    SUBHEADER_FILL = PatternFill("solid", fgColor="27272A")
    SUBHEADER_FONT = Font(bold=True, color="FFFFFF", size=8)
    thin = Border(
        left=Side(style="thin", color="E4E4E7"),
        right=Side(style="thin", color="E4E4E7"),
        top=Side(style="thin", color="E4E4E7"),
        bottom=Side(style="thin", color="E4E4E7"),
    )

    wb = Workbook()
    ws = wb.active
    ws.title = "Garment WIP"
    ws.freeze_panes = "A3"

    # Collect all unique stage names
    all_stages = []
    for row in rows:
        for s in row["stages"]:
            if s["stage_name"] not in all_stages:
                all_stages.append(s["stage_name"])

    # Header Row 1
    base_headers = ["Order ID", "Style No", "Style Name", "Customer", "Qty",
                    "Order Date", "Plan Ship", "Ex-Factory", "Destination", "Days Left", "Status"]
    all_headers = base_headers + all_stages
    for col, h in enumerate(all_headers, 1):
        cell = ws.cell(row=1, column=col, value=h)
        cell.fill = HEADER_FILL if col <= len(base_headers) else SUBHEADER_FILL
        cell.font = HEADER_FONT if col <= len(base_headers) else SUBHEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = thin
        ws.column_dimensions[get_column_letter(col)].width = max(12, len(h) + 2)

    # Data rows
    row_num = 2
    prev_customer = None
    for row in rows:
        # Customer separator
        if row["customer"] != prev_customer:
            ws.row_dimensions[row_num].height = 4
            row_num += 1
            prev_customer = row["customer"]

        stage_map = {s["stage_name"]: s["status"] for s in row["stages"]}
        data = [
            row["order_id"], row["style_no"], row["style_name"], row["customer"], row["quantity"],
            str(row["order_date"] or ""), str(row["planned_ship_date"] or ""),
            str(row["ex_factory_date"] or ""), row["destination"] or "",
            row["days_to_ship"], row["overall_status"],
        ] + [stage_map.get(s, "—") for s in all_stages]

        for col, val in enumerate(data, 1):
            cell = ws.cell(row=row_num, column=col, value=val)
            cell.border = thin
            cell.alignment = Alignment(vertical="center")
            cell.font = Font(size=9)
            # Apply status fill
            if col == len(base_headers):  # Status column
                cell.fill = STATUS_FILLS.get(row["overall_status"], PatternFill())
                cell.font = Font(size=9, bold=True)
            elif col > len(base_headers):  # Stage columns
                stage_status = stage_map.get(all_stages[col - len(base_headers) - 1], "pending")
                cell.fill = STATUS_FILLS.get(stage_status, PatternFill())
                cell.value = stage_status.replace("_", " ").title()
        row_num += 1

    ws.row_dimensions[1].height = 22
    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()
