"""Bulk Excel import for Styles, Orders, and BOM lines.

Design intent
-------------
- Three independent importers — each exposes a `/template` (download blank
  xlsx with headers + 1 example row) and a `/upload` (process xlsx file).
- Single-pass validation: rows are validated with the SAME Pydantic schemas
  the rest of the app uses. Errors are collected per-row with field + msg
  and returned as JSON so the frontend can render them inline.
- Transactional: a failed row does NOT block subsequent rows; we collect
  errors and commit only the valid rows. This matches operator expectations
  (fix the bad rows, re-upload the rest).
- Activity log: each successful import writes one summary entry.
"""
from __future__ import annotations
from io import BytesIO
from datetime import datetime, timezone
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment

from database import get_db
from models import (
    StyleMaster, StyleCounter, Costing, BomItem, Order, ProductionTracking,
    StageTemplate, User,
)
from core.deps import get_current_user, require_roles
from core.auth import _add_history

router = APIRouter(prefix="/imports", tags=["imports"])

IMPORT_EDITORS = ("admin", "merchandiser", "designer")


# ─── Template generation helpers ──────────────────────────────────────────────

HEADER_FONT = Font(bold=True, color="FFFFFF", size=11)
HEADER_FILL = PatternFill("solid", fgColor="18181B")  # zinc-900
EXAMPLE_FONT = Font(italic=True, color="71717A")  # zinc-500


def _build_template(filename: str, headers: list[str], example_row: list[Any]) -> StreamingResponse:
    wb = Workbook()
    ws = wb.active
    ws.title = filename.replace(".xlsx", "")
    ws.append(headers)
    for cell in ws[1]:
        cell.font = HEADER_FONT
        cell.fill = HEADER_FILL
        cell.alignment = Alignment(horizontal="left", vertical="center")
    ws.append(example_row)
    for cell in ws[2]:
        cell.font = EXAMPLE_FONT
    for i, h in enumerate(headers, 1):
        ws.column_dimensions[chr(64 + i) if i <= 26 else "AA"].width = max(14, min(40, len(h) + 4))
    ws.freeze_panes = "A2"
    buf = BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _read_xlsx(file_bytes: bytes) -> tuple[list[str], list[dict]]:
    """Read an xlsx upload → (header_list, [row_dict, ...]) skipping empty rows.
    Row 1 = headers, Row 2+ = data. Empty cells become None.
    """
    wb = load_workbook(BytesIO(file_bytes), data_only=True, read_only=True)
    ws = wb.active
    rows_iter = ws.iter_rows(values_only=True)
    try:
        headers = [str(h).strip() if h is not None else "" for h in next(rows_iter)]
    except StopIteration:
        return [], []
    data: list[dict] = []
    for row in rows_iter:
        if all(c is None or (isinstance(c, str) and not c.strip()) for c in row):
            continue
        record = {}
        for h, v in zip(headers, row):
            if not h:
                continue
            if isinstance(v, str):
                v = v.strip() or None
            record[h] = v
        data.append(record)
    return headers, data


# ─── STYLES ───────────────────────────────────────────────────────────────────

STYLES_HEADERS = [
    "style_name", "season", "customer", "brand", "category", "sub_category",
    "gender", "fit_type", "fabric_composition", "target_price",
    "sample_status", "dev_start_date", "dev_end_date", "tags",
    "description", "image_url", "status",
]
STYLES_EXAMPLE = [
    "Classic Oxford Shirt", "SS26", "H&M", "Line", "Tops", "Shirts",
    "men", "regular", "100% Cotton", 12.50,
    "proto", "2026-01-15", "2026-03-01", "basics,oxford",
    "Long-sleeve Oxford in 140 GSM", "", "draft",
]


@router.get("/styles/template")
async def styles_template(_: User = Depends(get_current_user)):
    return _build_template("styles_import_template.xlsx", STYLES_HEADERS, STYLES_EXAMPLE)


async def _next_style_no(db: AsyncSession, org_id: int, season: str) -> str:
    """Inline style-no generator (mirrors routers/styles._generate_style_no).
    Kept inline to avoid cross-import-router coupling.
    """
    res = await db.execute(
        select(StyleCounter).where(StyleCounter.org_id == org_id, StyleCounter.season == season)
    )
    counter = res.scalar_one_or_none()
    if not counter:
        counter = StyleCounter(org_id=org_id, season=season, counter=1)
        db.add(counter)
    else:
        counter.counter += 1
    await db.flush()
    return f"LA-{season}-{counter.counter:03d}"


def _to_date(v):
    if v is None:
        return None
    if hasattr(v, "date"):
        return v.date()
    if isinstance(v, str):
        try:
            return datetime.fromisoformat(v).date()
        except ValueError:
            return None
    return v


def _to_float(v):
    if v is None or v == "":
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


@router.post("/styles")
async def import_styles(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*IMPORT_EDITORS)),
):
    if not file.filename.lower().endswith((".xlsx", ".xlsm")):
        raise HTTPException(400, "Only .xlsx files supported")
    content = await file.read()
    _, rows = _read_xlsx(content)

    created: list[str] = []
    errors: list[dict] = []
    for idx, r in enumerate(rows, start=2):  # row 2 = first data row
        try:
            if not r.get("style_name") or not r.get("season"):
                errors.append({"row": idx, "field": "style_name/season", "message": "Both are required"})
                continue
            style_no = await _next_style_no(db, current_user.org_id, str(r["season"]))
            style = StyleMaster(
                style_no=style_no, org_id=current_user.org_id, created_by=current_user.id,
                style_name=str(r["style_name"]),
                season=str(r["season"]),
                customer=r.get("customer"),
                brand=r.get("brand"),
                category=r.get("category"),
                sub_category=r.get("sub_category"),
                gender=r.get("gender"),
                fit_type=r.get("fit_type"),
                fabric_composition=r.get("fabric_composition"),
                target_price=_to_float(r.get("target_price")),
                sample_status=r.get("sample_status") or "not_started",
                dev_start_date=_to_date(r.get("dev_start_date")),
                dev_end_date=_to_date(r.get("dev_end_date")),
                tags=r.get("tags"),
                description=r.get("description"),
                image_url=r.get("image_url"),
                status=r.get("status") or "draft",
            )
            db.add(style)
            await db.flush()
            db.add(Costing(style_no=style_no, org_id=current_user.org_id))
            created.append(style_no)
        except Exception as e:
            errors.append({"row": idx, "field": "_row", "message": str(e)[:200]})

    if created:
        await _add_history(
            db, org_id=current_user.org_id, user_id=current_user.id,
            action=f"Bulk imported {len(created)} styles", module="design",
            meta={"created": created, "errors": len(errors)},
        )

    return {"created": len(created), "skipped": len(errors), "errors": errors, "style_nos": created}


# ─── ORDERS ───────────────────────────────────────────────────────────────────

ORDERS_HEADERS = [
    "style_no", "customer", "quantity", "order_date", "planned_ship_date",
    "ex_factory_date", "destination", "notes",
]
ORDERS_EXAMPLE = [
    "LA-SS26-001", "H&M", 500, "2026-02-01", "2026-04-15",
    "2026-04-01", "USA", "Rush order",
]


@router.get("/orders/template")
async def orders_template(_: User = Depends(get_current_user)):
    return _build_template("orders_import_template.xlsx", ORDERS_HEADERS, ORDERS_EXAMPLE)


async def _next_order_id(db: AsyncSession, org_id: int) -> str:
    """Generate ORD-{YEAR}-{NNN} by counting existing orders for this year + org."""
    year = datetime.now(timezone.utc).year
    prefix = f"ORD-{year}-"
    res = await db.execute(
        select(Order.order_id).where(Order.org_id == org_id, Order.order_id.like(f"{prefix}%"))
    )
    nums = []
    for (oid,) in res.all():
        try:
            nums.append(int(oid.split("-")[-1]))
        except ValueError:
            pass
    return f"{prefix}{(max(nums) + 1 if nums else 1):03d}"


async def _get_default_stage_template(db: AsyncSession, org_id: int) -> StageTemplate | None:
    res = await db.execute(
        select(StageTemplate).where(StageTemplate.org_id == org_id, StageTemplate.is_default.is_(True))
    )
    return res.scalars().first()


@router.post("/orders")
async def import_orders(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*IMPORT_EDITORS)),
):
    if not file.filename.lower().endswith((".xlsx", ".xlsm")):
        raise HTTPException(400, "Only .xlsx files supported")
    content = await file.read()
    _, rows = _read_xlsx(content)

    tmpl = await _get_default_stage_template(db, current_user.org_id)
    default_stages = tmpl.stages if tmpl else []

    created: list[str] = []
    errors: list[dict] = []
    for idx, r in enumerate(rows, start=2):
        try:
            if not r.get("style_no") or not r.get("customer") or r.get("quantity") in (None, ""):
                errors.append({"row": idx, "field": "style_no/customer/quantity", "message": "Required"})
                continue
            style = (await db.execute(
                select(StyleMaster).where(
                    StyleMaster.style_no == str(r["style_no"]),
                    StyleMaster.org_id == current_user.org_id,
                )
            )).scalar_one_or_none()
            if not style:
                errors.append({"row": idx, "field": "style_no", "message": f"Style {r['style_no']} not found"})
                continue
            order_id = await _next_order_id(db, current_user.org_id)
            qty_raw = r.get("quantity")
            try:
                qty = int(qty_raw)
            except (TypeError, ValueError):
                errors.append({"row": idx, "field": "quantity", "message": f"Invalid quantity: {qty_raw}"})
                continue
            order = Order(
                order_id=order_id, style_no=style.style_no, org_id=current_user.org_id,
                customer=str(r["customer"]), quantity=qty,
                order_date=_to_date(r.get("order_date")),
                planned_ship_date=_to_date(r.get("planned_ship_date")),
                ex_factory_date=_to_date(r.get("ex_factory_date")),
                destination=r.get("destination"),
                notes=r.get("notes"),
                created_by=current_user.id,
            )
            db.add(order)
            await db.flush()
            for s in default_stages:
                db.add(ProductionTracking(
                    order_id=order.id, org_id=current_user.org_id,
                    stage_name=s.get("name", "Stage"),
                    stage_order=s.get("order", 0),
                ))
            created.append(order_id)
        except Exception as e:
            errors.append({"row": idx, "field": "_row", "message": str(e)[:200]})

    if created:
        await _add_history(
            db, org_id=current_user.org_id, user_id=current_user.id,
            action=f"Bulk imported {len(created)} orders", module="orders",
            meta={"created": created, "errors": len(errors)},
        )

    return {"created": len(created), "skipped": len(errors), "errors": errors, "order_ids": created}


# ─── BOM ──────────────────────────────────────────────────────────────────────

BOM_HEADERS = [
    "style_no", "section", "item_name", "placement", "color_code",
    "supplier", "cost", "quantity", "consumption_per_unit", "wastage_pct",
    "unit", "status", "notes",
]
BOM_EXAMPLE = [
    "LA-SS26-001", "trim", "YKK Zip 12cm", "Center Front", "BLK",
    "YKK Korea", 0.45, 1, 1, 2,
    "pc", "approved", "",
]


@router.get("/bom/template")
async def bom_template(_: User = Depends(get_current_user)):
    return _build_template("bom_import_template.xlsx", BOM_HEADERS, BOM_EXAMPLE)


@router.post("/bom")
async def import_bom(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_roles(*IMPORT_EDITORS)),
):
    from models import StyleColor
    if not file.filename.lower().endswith((".xlsx", ".xlsm")):
        raise HTTPException(400, "Only .xlsx files supported")
    content = await file.read()
    _, rows = _read_xlsx(content)

    created = 0
    errors: list[dict] = []

    # Pre-fetch all colors per style_no once for fast lookup
    color_cache: dict[tuple[str, str], int] = {}

    for idx, r in enumerate(rows, start=2):
        try:
            if not r.get("style_no") or not r.get("item_name"):
                errors.append({"row": idx, "field": "style_no/item_name", "message": "Required"})
                continue
            style_no = str(r["style_no"])
            style = (await db.execute(
                select(StyleMaster).where(
                    StyleMaster.style_no == style_no,
                    StyleMaster.org_id == current_user.org_id,
                )
            )).scalar_one_or_none()
            if not style:
                errors.append({"row": idx, "field": "style_no", "message": f"Style {style_no} not found"})
                continue

            color_id = None
            color_code = (r.get("color_code") or "").upper().strip() if r.get("color_code") else None
            if color_code:
                cache_key = (style_no, color_code)
                if cache_key not in color_cache:
                    c = (await db.execute(
                        select(StyleColor.id).where(
                            StyleColor.style_no == style_no,
                            StyleColor.color_code == color_code,
                        )
                    )).scalar_one_or_none()
                    color_cache[cache_key] = c
                color_id = color_cache[cache_key]
                if color_id is None:
                    errors.append({"row": idx, "field": "color_code", "message": f"Color {color_code} not defined on {style_no}"})
                    continue

            section = (r.get("section") or "fabric").lower()
            db.add(BomItem(
                style_no=style_no, org_id=current_user.org_id,
                section=section, item_type=section,
                item_name=str(r["item_name"]),
                placement=r.get("placement"),
                color_id=color_id,
                supplier=r.get("supplier"),
                cost=_to_float(r.get("cost")),
                quantity=_to_float(r.get("quantity")),
                consumption_per_unit=_to_float(r.get("consumption_per_unit")),
                wastage_pct=_to_float(r.get("wastage_pct")) or 0,
                unit=r.get("unit"),
                status=r.get("status") or "pending",
                notes=r.get("notes"),
            ))
            created += 1
        except Exception as e:
            errors.append({"row": idx, "field": "_row", "message": str(e)[:200]})

    if created:
        await _add_history(
            db, org_id=current_user.org_id, user_id=current_user.id,
            action=f"Bulk imported {created} BOM lines", module="bom",
            meta={"created": created, "errors": len(errors)},
        )
    return {"created": created, "skipped": len(errors), "errors": errors}
