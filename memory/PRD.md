# Line Apparel ERP + PLM — Product Requirements & Roadmap

## System Overview
Production-focused, style-centric Apparel ERP + PLM system. **Style Number (style_no)** is the single source of truth — every entity links back to it.

**Tech Stack:** FastAPI + React + SQLite (aiosqlite) | JWT auth | Multi-tenant (org_id)
**Version:** 4.1 | **Last Updated:** May 2026 (Phase 1 — Style Master + Variants + BOM enrichment)

---

## What Was Built in v4.1 (May 2026) — Phase 1: Foundation Strengthening

### Style Master Enrichment
Added 10 production-grade fields to `style_masters`:
- `brand`, `sub_category` — taxonomy depth
- `gender` (men | women | unisex | kids)
- `fit_type` (regular | slim | oversized | relaxed | tailored | boxy)
- `fabric_composition` — text like "100% Cotton" or "60% Cotton, 40% Poly"
- `target_price` — FOB / wholesale target
- `sample_status` (not_started | proto | fit_sample | size_set | pp_sample | approved)
- `dev_start_date`, `dev_end_date` — development timeline
- `tags` — comma-separated keywords

### Style Variants Engine (NEW)
Three new relational tables driving the **SKU atom**:
- `style_colors` — color_code, color_name, hex_code, pantone, sort_order, status
- `style_sizes` — size_code, size_label, size_group, sort_order, status
- `style_skus` — auto-materialized cartesian product, `sku_code = {style_no}-{COLOR}-{SIZE}` (e.g. `LA-SS26-001-BLK-M`)

**Behavior:** Adding a color auto-creates an SKU per existing size, and vice versa. Duplicates are rejected at the API. Rename collisions on PUT are blocked. Deleting a color/size cascade-removes its SKUs.

### Style Measurements (POM) (NEW)
New table `style_measurements` for tech-pack point-of-measure charts:
- `pom_code`, `pom_name`, `tolerance_minus`, `tolerance_plus`, `unit` (cm | inch)
- `values` JSON keyed by size_code → numeric measurement

### BOM Restructure
Added 5 new columns to `bom_items`:
- `section` (fabric | trim | embellishment | care | packaging) — primary grouping
- `placement` — where the item goes (e.g. "Center Front")
- `color_id` FK → style_colors — optional color-specific BOM lines
- `consumption_per_unit`, `wastage_pct` — costing inputs
- `version` — line versioning (BOM stays live; no order-snapshotting per user direction)

**Validation:** `color_id` must belong to the same style (rejected at API).

### Frontend
- `StyleCreate.jsx` — full form with all new fields, 3 sections (Identity / Spec / Description)
- `StyleDetail.jsx` — restructured tabs: Overview → Variants → BOM → Measurements → Costing → Orders → History; edit-mode covers all 10 new fields
- `VariantsPanel.jsx` — Colors list with hex swatch + color picker, Sizes list, live SKU Matrix grid (color rows × size columns)
- `MeasurementsPanel.jsx` — POM table with per-size value editor + tolerance + unit toggle
- BOM tab — section + color filters, color swatch column, new fields editable in modal

### Migration Infrastructure (NEW)
- `migrations.py` — idempotent additive-only ALTER TABLE runner (works on SQLite + PostgreSQL) with row-level backfill for legacy data. Keeps schema migrations modular & decoupled from app code in preparation for future Postgres cutover.

---

## Auto-Generated Numbers
- **Style No:** `LA-{SEASON}-{NNN}` (per-season counter per org)
- **SKU:** `{style_no}-{COLOR_CODE}-{SIZE_CODE}` (auto-materialized cartesian product)
- **Order:** `ORD-{YEAR}-{NNN}`
- **Sales Order:** `SO-{YEAR}-{NNN}`

---

## RBAC (Role-Based Access)
| Role | Permissions |
|------|-------------|
| admin | Full access + user management + stage config |
| designer | Style + BOM + Variants + Measurements read/write |
| pattern_maker | Production stage + Measurements updates |
| merchandiser | Costing + Orders + Stage tracking + Variants/BOM |
| production | Production stage status updates |
| vendor | View-only (future) |

---

## Test Credentials
See `/app/memory/test_credentials.md`. Admin: `admin@threadcore.com` / `admin123`.

---

## Prioritized Backlog

### P0 (User explicitly held off)
- [ ] External PostgreSQL migration for deployment (deferred until platform is mature)

### P1 (In-progress strengthening — Phase 2 next)
- [ ] **Bulk Excel import system** — Styles, Orders, BOM lines (openpyxl, error-row download)
- [ ] **PDF tech pack export** per style (reportlab or weasyprint, includes BOM, costing, measurements, swatches)
- [ ] Inventory refinement — SKU-level stock, lot/batch tracking, GRN with PO refs, auto-deduction on stage approval
- [ ] Production/WIP workflow enhancements — stage approval workflows, capacity planning hooks
- [ ] EDI architecture prep — 850 PO, 856 ASN, 810 Invoice models + JSON schemas
- [ ] Analytics dashboard foundation — on-time delivery %, cutting loss, OTIF metrics
- [ ] AI-assisted workflow integrations — auto-fill BOM from similar styles, sample status alerts, cost variance flags

### P2 (Future)
- [ ] Architecture / ER / Module / Workflow diagrams (downloadable PDFs)
- [ ] Pattern Maker portal (dedicated fit stage view)
- [ ] Fabric WIP report (separate from Garment WIP)
- [ ] Email notifications for delayed stages / pending approvals (SendGrid)
- [ ] Style image upload (currently URL-based) → object storage
- [ ] Customer portal (view-only order tracker)
- [ ] Mobile-optimized factory view for stage updates
- [ ] QR code per order for quick stage updates
- [ ] BOM versioning UI (snapshot history view; backend already has version field)
- [ ] Soft-delete for SKUs once wired into sales orders (currently hard-deleted)
- [ ] Replace native HTML5 date pickers with shadcn Calendar/Popover for visual consistency
- [ ] Refactor StyleDetail.jsx — extract BOMPanel/CostingPanel/CommentsPanel sub-components

---

## Architecture Notes (for Postgres cutover readiness)
- All ORM models live on a shared `Base` (`/app/backend/base.py`) — no SQLite-specific column types.
- `migrations.py` uses `CreateColumn` DDL — portable to PostgreSQL.
- All datetime columns use `DateTime(timezone=True)` with `datetime.now(timezone.utc)`.
- JSON columns are SQLAlchemy `JSON` (works as JSON on Postgres, TEXT on SQLite).
- Connection args are dialect-aware in `database.py`.

When switching: change `DATABASE_URL` → `postgresql+asyncpg://...`, restart. `init_db` will reach feature-parity automatically.
