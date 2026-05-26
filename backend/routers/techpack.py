"""PDF Tech Pack export per style.

Composes a print-ready tech pack PDF using reportlab Platypus. Sections:
  1. Cover header (style_no, name, customer, brand, season, image)
  2. Key facts grid (gender, fit, composition, target price, sample status, dates)
  3. Colorways (hex swatches + pantone)
  4. Size run
  5. Measurement chart (POM rows × sizes columns)
  6. BOM grouped by section
  7. Costing breakdown
  8. Footer: generated_at + style_no on every page

Design intent: this is a *printable* artifact — keep typography clean,
no emoji, no colors that don't survive B&W printing.
"""
from __future__ import annotations
from io import BytesIO
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm, mm
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak,
    KeepTogether,
)
from reportlab.pdfgen import canvas

from database import get_db
from models import (
    StyleMaster, StyleColor, StyleSize, StyleMeasurement, BomItem, Costing, User,
)
from core.deps import get_current_user

router = APIRouter(tags=["techpack"])


# ─── Styling tokens ──────────────────────────────────────────────────────────

ZINC_900 = colors.HexColor("#18181B")
ZINC_700 = colors.HexColor("#3F3F46")
ZINC_500 = colors.HexColor("#71717A")
ZINC_300 = colors.HexColor("#D4D4D8")
ZINC_100 = colors.HexColor("#F4F4F5")
ZINC_50 = colors.HexColor("#FAFAFA")


def _styles():
    ss = getSampleStyleSheet()
    s = {
        "h1": ParagraphStyle("h1", parent=ss["Heading1"], fontName="Helvetica-Bold",
                             fontSize=22, textColor=ZINC_900, leading=26, spaceAfter=4),
        "h2": ParagraphStyle("h2", parent=ss["Heading2"], fontName="Helvetica-Bold",
                             fontSize=11, textColor=ZINC_900, leading=14, spaceBefore=14, spaceAfter=6,
                             borderPadding=0),
        "sub": ParagraphStyle("sub", parent=ss["Normal"], fontName="Helvetica",
                              fontSize=9, textColor=ZINC_500, leading=12),
        "body": ParagraphStyle("body", parent=ss["Normal"], fontName="Helvetica",
                               fontSize=9, textColor=ZINC_900, leading=12),
        "mono": ParagraphStyle("mono", parent=ss["Normal"], fontName="Courier-Bold",
                               fontSize=11, textColor=ZINC_900, leading=13),
        "label": ParagraphStyle("label", parent=ss["Normal"], fontName="Helvetica-Bold",
                                fontSize=7, textColor=ZINC_500, leading=10),
        "value": ParagraphStyle("value", parent=ss["Normal"], fontName="Helvetica",
                                fontSize=10, textColor=ZINC_900, leading=13),
    }
    return s


def _section_header(text: str, st: dict):
    """A section header with an underline rule."""
    tbl = Table([[Paragraph(text.upper(), st["h2"])]], colWidths=[18 * cm])
    tbl.setStyle(TableStyle([
        ("LINEBELOW", (0, 0), (-1, -1), 0.6, ZINC_900),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
    ]))
    return tbl


def _kv_grid(pairs: list[tuple[str, str]], st: dict, cols: int = 3):
    """Render label/value pairs in a `cols`-wide grid."""
    rows = []
    cur = []
    for label, value in pairs:
        cell = [Paragraph(label.upper(), st["label"]),
                Paragraph(str(value) if value not in (None, "") else "—", st["value"])]
        cur.append(cell)
        if len(cur) == cols:
            rows.append(cur); cur = []
    if cur:
        while len(cur) < cols:
            cur.append([Paragraph("", st["label"]), Paragraph("", st["value"])])
        rows.append(cur)

    col_w = 18 * cm / cols
    flat = []
    for row in rows:
        flat.append([Table([[c[0]], [c[1]]], colWidths=[col_w - 0.4 * cm],
                           style=TableStyle([("BOTTOMPADDING", (0, 0), (-1, -1), 1)])) for c in row])
    tbl = Table(flat, colWidths=[col_w] * cols)
    tbl.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
    ]))
    return tbl


def _hex_to_rl(hex_code: str | None):
    if not hex_code:
        return ZINC_100
    try:
        return colors.HexColor(hex_code)
    except Exception:
        return ZINC_100


def _footer(canv: canvas.Canvas, doc, *, style_no: str):
    canv.saveState()
    canv.setFont("Helvetica", 7)
    canv.setFillColor(ZINC_500)
    canv.drawString(2 * cm, 1 * cm, f"Tech Pack · {style_no}")
    canv.drawRightString(A4[0] - 2 * cm, 1 * cm,
                         f"Page {doc.page} · Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}")
    canv.setStrokeColor(ZINC_300)
    canv.line(2 * cm, 1.3 * cm, A4[0] - 2 * cm, 1.3 * cm)
    canv.restoreState()


@router.get("/styles/{style_no}/techpack/pdf")
async def export_techpack_pdf(
    style_no: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # ─── Fetch everything in a few queries ─────────────────────────────────
    res = await db.execute(
        select(StyleMaster).where(
            StyleMaster.style_no == style_no,
            StyleMaster.org_id == current_user.org_id,
        )
    )
    style = res.scalar_one_or_none()
    if not style:
        raise HTTPException(404, "Style not found")

    colors_list = (await db.execute(
        select(StyleColor).where(StyleColor.style_no == style_no)
        .order_by(StyleColor.sort_order, StyleColor.color_code)
    )).scalars().all()

    sizes_list = (await db.execute(
        select(StyleSize).where(StyleSize.style_no == style_no)
        .order_by(StyleSize.sort_order, StyleSize.size_code)
    )).scalars().all()

    measurements = (await db.execute(
        select(StyleMeasurement).where(StyleMeasurement.style_no == style_no)
        .order_by(StyleMeasurement.sort_order, StyleMeasurement.pom_code)
    )).scalars().all()

    boms = (await db.execute(
        select(BomItem).where(BomItem.style_no == style_no)
        .options(selectinload(BomItem.color))
        .order_by(BomItem.section, BomItem.created_at)
    )).scalars().all()

    costing = (await db.execute(
        select(Costing).where(Costing.style_no == style_no)
    )).scalar_one_or_none()

    # ─── Compose PDF ───────────────────────────────────────────────────────
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        leftMargin=2 * cm, rightMargin=2 * cm,
        topMargin=1.8 * cm, bottomMargin=1.8 * cm,
        title=f"Tech Pack {style_no}", author="Line Apparel ERP+PLM",
    )
    st = _styles()
    story = []

    # Cover
    story.append(Paragraph(style.style_name, st["h1"]))
    story.append(Paragraph(
        f'<font face="Courier-Bold" color="#18181B">{style.style_no}</font>'
        + (f'  ·  {style.customer}' if style.customer else "")
        + (f'  ·  {style.brand}' if style.brand else ""),
        st["sub"],
    ))
    story.append(Spacer(1, 0.6 * cm))

    # Key facts grid
    story.append(_section_header("Style Details", st))
    pairs = [
        ("Style No", style.style_no), ("Season", style.season), ("Status", style.status),
        ("Customer", style.customer), ("Brand", style.brand), ("Sample Status", (style.sample_status or "—").replace("_", " ")),
        ("Category", style.category), ("Sub-Category", style.sub_category), ("Gender", style.gender),
        ("Fit Type", style.fit_type),
        ("Target FOB", f"${float(style.target_price):.2f}" if style.target_price else None),
        ("Dev Window",
         f"{style.dev_start_date} → {style.dev_end_date}" if (style.dev_start_date or style.dev_end_date) else None),
    ]
    story.append(_kv_grid(pairs, st, cols=3))
    if style.fabric_composition:
        story.append(Spacer(1, 0.2 * cm))
        story.append(_kv_grid([("Fabric Composition", style.fabric_composition)], st, cols=1))
    if style.tags:
        story.append(_kv_grid([("Tags", style.tags)], st, cols=1))
    if style.description:
        story.append(Spacer(1, 0.2 * cm))
        story.append(_kv_grid([("Description", style.description)], st, cols=1))

    # ─── Colorways ─────────────────────────────────────────────────────────
    story.append(_section_header("Colorways", st))
    if colors_list:
        hdr = ["", "Code", "Color Name", "Hex", "Pantone", "Status"]
        rows = [hdr]
        for c in colors_list:
            rows.append(["", c.color_code, c.color_name, c.hex_code or "—", c.pantone or "—", c.status])
        tbl = Table(rows, colWidths=[1.2 * cm, 2.5 * cm, 5 * cm, 2.8 * cm, 3 * cm, 2 * cm])
        ts = [
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 7),
            ("TEXTCOLOR", (0, 0), (-1, 0), ZINC_500),
            ("BACKGROUND", (0, 0), (-1, 0), ZINC_50),
            ("FONTSIZE", (0, 1), (-1, -1), 9),
            ("FONTNAME", (1, 1), (1, -1), "Courier-Bold"),
            ("LINEBELOW", (0, 0), (-1, 0), 0.4, ZINC_300),
            ("LINEBELOW", (0, 1), (-1, -1), 0.2, ZINC_100),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ]
        # Render hex swatches in first column
        for i, c in enumerate(colors_list, start=1):
            ts.append(("BACKGROUND", (0, i), (0, i), _hex_to_rl(c.hex_code)))
        tbl.setStyle(TableStyle(ts))
        story.append(tbl)
    else:
        story.append(Paragraph("No colorways defined.", st["sub"]))

    # ─── Size Run ──────────────────────────────────────────────────────────
    story.append(_section_header("Size Run", st))
    if sizes_list:
        size_codes = " · ".join(s.size_code for s in sizes_list)
        story.append(Paragraph(size_codes, st["mono"]))
    else:
        story.append(Paragraph("No sizes defined.", st["sub"]))

    # ─── Measurements ─────────────────────────────────────────────────────
    story.append(_section_header("Measurement Chart (POM)", st))
    if measurements and sizes_list:
        head = ["POM", "Description", "Tol"] + [s.size_code for s in sizes_list] + ["Unit"]
        rows = [head]
        for m in measurements:
            tol = ""
            if m.tolerance_plus is not None or m.tolerance_minus is not None:
                tol = f"±{m.tolerance_plus or m.tolerance_minus or 0}"
            row = [m.pom_code, m.pom_name, tol]
            for s in sizes_list:
                v = (m.values or {}).get(s.size_code)
                row.append(str(v) if v is not None else "—")
            row.append(m.unit)
            rows.append(row)
        # Adaptive col widths
        sized_w = max(1.2 * cm, min(2 * cm, 11 * cm / max(len(sizes_list), 1)))
        widths = [2 * cm, 5 * cm, 1.4 * cm] + [sized_w] * len(sizes_list) + [1.2 * cm]
        tbl = Table(rows, colWidths=widths, repeatRows=1)
        tbl.setStyle(TableStyle([
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 7),
            ("TEXTCOLOR", (0, 0), (-1, 0), ZINC_500),
            ("BACKGROUND", (0, 0), (-1, 0), ZINC_50),
            ("FONTSIZE", (0, 1), (-1, -1), 8),
            ("FONTNAME", (0, 1), (0, -1), "Courier-Bold"),
            ("FONTNAME", (3, 1), (-2, -1), "Courier"),
            ("ALIGN", (3, 1), (-1, -1), "CENTER"),
            ("LINEBELOW", (0, 0), (-1, 0), 0.4, ZINC_300),
            ("LINEBELOW", (0, 1), (-1, -1), 0.2, ZINC_100),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 4),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ]))
        story.append(tbl)
    else:
        story.append(Paragraph("No measurements defined." if not measurements else "No sizes defined.", st["sub"]))

    # ─── BOM ──────────────────────────────────────────────────────────────
    story.append(PageBreak())
    story.append(_section_header("Bill of Materials", st))
    if boms:
        # Group by section
        sections: dict[str, list] = {}
        for b in boms:
            sections.setdefault(b.section or b.item_type or "fabric", []).append(b)
        for section_name, items in sections.items():
            story.append(Spacer(1, 0.3 * cm))
            story.append(Paragraph(section_name.upper(), st["label"]))
            hdr = ["Item", "Placement", "Color", "Supplier", "Cost", "Qty", "Cons/Unit", "Waste%", "Unit", "Status"]
            rows = [hdr]
            for b in items:
                rows.append([
                    b.item_name,
                    b.placement or "—",
                    (b.color.color_code if b.color else "—"),
                    b.supplier or "—",
                    f"${float(b.cost):.2f}" if b.cost is not None else "—",
                    str(b.quantity) if b.quantity is not None else "—",
                    str(b.consumption_per_unit) if b.consumption_per_unit is not None else "—",
                    f"{b.wastage_pct}%" if b.wastage_pct is not None else "—",
                    b.unit or "—",
                    b.status,
                ])
            tbl = Table(rows, colWidths=[3.6 * cm, 2.5 * cm, 1.3 * cm, 2.5 * cm, 1.4 * cm,
                                         1.3 * cm, 1.5 * cm, 1.4 * cm, 1 * cm, 1.5 * cm],
                        repeatRows=1)
            tbl.setStyle(TableStyle([
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 7),
                ("TEXTCOLOR", (0, 0), (-1, 0), ZINC_500),
                ("BACKGROUND", (0, 0), (-1, 0), ZINC_50),
                ("FONTSIZE", (0, 1), (-1, -1), 8),
                ("FONTNAME", (4, 1), (8, -1), "Courier"),
                ("ALIGN", (4, 1), (8, -1), "RIGHT"),
                ("LINEBELOW", (0, 0), (-1, 0), 0.4, ZINC_300),
                ("LINEBELOW", (0, 1), (-1, -1), 0.2, ZINC_100),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 4),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]))
            story.append(KeepTogether(tbl))
    else:
        story.append(Paragraph("No BOM lines defined.", st["sub"]))

    # ─── Costing ──────────────────────────────────────────────────────────
    story.append(_section_header("Costing Breakdown", st))
    if costing:
        cur = costing.currency or "USD"
        def _fmt(v):
            return f"{cur} {float(v):.2f}" if v is not None else "—"
        rows = [
            ["Fabric Cost", _fmt(costing.fabric_cost)],
            ["Trim Cost", _fmt(costing.trim_cost)],
            ["Labor Cost", _fmt(costing.labor_cost)],
            ["Overhead Cost", _fmt(costing.overhead_cost)],
            ["Total Cost", _fmt(costing.total_cost)],
        ]
        tbl = Table(rows, colWidths=[6 * cm, 4 * cm])
        tbl.setStyle(TableStyle([
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
            ("FONTNAME", (1, 0), (1, -1), "Courier"),
            ("ALIGN", (1, 0), (1, -1), "RIGHT"),
            ("LINEBELOW", (0, -2), (-1, -2), 0.4, ZINC_300),
            ("LINEBELOW", (0, 0), (-1, -3), 0.2, ZINC_100),
            ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ]))
        story.append(tbl)
        if costing.notes:
            story.append(Spacer(1, 0.3 * cm))
            story.append(Paragraph(costing.notes, st["sub"]))
    else:
        story.append(Paragraph("Costing not yet entered.", st["sub"]))

    def _on_page(canv, doc): _footer(canv, doc, style_no=style_no)
    doc.build(story, onFirstPage=_on_page, onLaterPages=_on_page)
    buf.seek(0)

    return StreamingResponse(
        buf, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="techpack_{style_no}.pdf"'},
    )
