# Line Apparel ERP + PLM v3.0 — PRD

## System Overview
Production-focused, style-centric Apparel ERP + PLM system. **Style Number (style_no)** is the single source of truth — every entity links back to it.

**Tech Stack:** FastAPI + React + SQLite (aiosqlite) | JWT auth | Multi-tenant (org_id)  
**Version:** 3.0 | **Last Updated:** April 2026

---

## Auto-Generated Style Numbers
Format: `LA-{SEASON}-{3-digit sequence}`  
Examples: `LA-SS26-001`, `LA-AW26-042`, `LA-Resort2026-003`  
Counter stored per season per org in `style_counters` table — atomic generation.

---

## Core Data Model

### style_masters (primary entity)
style_no (PK, auto-gen) | style_name | season | customer | category | description | image_url | status | org_id | created_by

### bom_items
FK: style_no | item_type (fabric/trim/label/packaging) | item_name | supplier | cost | quantity | unit | status (pending/approved/rejected)

### costings
FK: style_no | fabric_cost | trim_cost | labor_cost | overhead_cost | total_cost | currency

### orders
order_id (auto: ORD-2026-001) | FK: style_no | customer | order_date | planned_ship_date | ex_factory_date | destination | quantity | status

### production_tracking (WIP)
FK: order_id | stage_name | stage_order | status | planned_date | submission_date | approval_date | remarks

### stage_templates (configurable)
template_name | stages (JSON: [{name, order, is_required, expected_days}]) | is_default

### activity_history
FK: style_no | FK: order_id | user_id | action | module (design/bom/costing/production/orders) | meta (JSON)

---

## Default Production Stages (Garment Workflow)
1. Trim Submission (7d)
2. Label Submission (7d)
3. 1st Fit (14d)
4. 2nd Fit (7d)
5. PP Sample (14d)
6. Inline Inspection (7d)
7. Final Inspection (7d)
8. TOP Approval (5d)

## Default Stage Template (Fabric Workflow)
1. Fabric Order → 2. Swatch Approval → 3. Lab Dip → 4. Bulk Production → 5. Fabric Inspection → 6. Fabric Delivery

---

## RBAC (Role-Based Access)
| Role | Permissions |
|------|-------------|
| admin | Full access + user management + stage config |
| designer | Style + BOM read/write |
| pattern_maker | Production stage updates (fit/pattern stages) |
| merchandiser | Costing + Orders + Stage tracking |
| production | Production stage status updates |
| vendor | View-only (future) |

---

## API Endpoints
- `POST /api/styles` → auto-generates style_no
- `GET /api/styles/{style_no}` + `/bom`, `/costing`, `/history`
- `POST /api/orders` → auto-generates order_id + initializes all stages from template
- `GET /api/orders/{id}/tracking` → all WIP stages
- `PUT /api/tracking/{id}` → update stage status + logs to history
- `GET /api/reports/wip/garment` → grouped by customer, On Track/At Risk/Delayed
- `GET /api/reports/wip/garment/export` → Excel download (openpyxl, color-coded)
- `GET/POST/PUT /api/stage-templates` → admin configures workflows

---

## WIP Status Calculation
- **On Track**: no overdue stages, days_to_ship ≥ 14
- **At Risk**: 1 delayed stage OR days_to_ship < 14
- **Delayed**: ship date passed OR 2+ delayed stages

---

## Implemented Pages
- `/styles` — Style Library with search/filter (style_no, name, customer, season, category)
- `/styles/new` — Style Create with auto-number preview
- `/styles/:styleNo` — Style Detail: Overview | BOM | Costing | Orders | History tabs
- `/orders/:orderId` — Order Detail with visual stage pipeline + table update
- `/wip` — WIP Dashboard (customer-grouped, color-coded status)
- `/reports` — WIP Reports + Excel Export button
- `/settings/stages` — Admin: Stage Template configurator
- `/admin` — User Management

---

## Test Credentials
- Admin: admin@threadcore.com / admin123
- Organization: Line Apparel (org_id: 1)
- URL: https://production-hub-246.preview.emergentagent.com

---

## Prioritized Backlog

### P0 (Deployment)
- [ ] Database persistence on restart (PostgreSQL or external SQLite mount)
- [ ] Deployment readiness (Emergent requires MongoDB — evaluate migration path)

### P1 (Business Value)
- [ ] Pattern Maker portal (dedicated fit stage view)
- [ ] Fabric WIP report (separate from Garment WIP)
- [ ] Email notifications for delayed stages / pending approvals
- [ ] Style image upload (currently URL-based)
- [ ] Bulk import (Excel → styles, orders)
- [ ] EDI structure: ASN, Order Confirmation, Invoice schemas

### P2 (Future)
- [ ] Customer portal (view-only order tracker)
- [ ] Mobile-optimized factory view for stage updates
- [ ] Advanced analytics (on-time delivery %, cutting loss trends)
- [ ] QR code per order for quick stage updates
