# Line Apparel ERP + PLM — Product Requirements Document
**Version:** 2.0 | **Last Updated:** April 2026

---

## System Overview
Full-stack ERP + PLM + WMS system for the apparel manufacturing industry. Architecture: modular monolith, multi-tenant SaaS (org_id isolation), built on FastAPI + React + PostgreSQL.

**Tech Stack:** FastAPI (Python), React (JavaScript, TypeScript-ready), PostgreSQL, JWT httpOnly cookie auth

---

## Architecture

### Backend Structure
```
/app/backend/
├── server.py          # FastAPI app entry, migration runner, org+admin seeding
├── database.py        # SQLAlchemy async engine (PostgreSQL)
├── models.py          # All 30 ORM models
├── schemas.py         # All Pydantic schemas
├── core/
│   ├── auth.py        # JWT (org_id in token), bcrypt, cookies
│   └── deps.py        # get_current_user, require_roles, log_activity, create_notification
└── routers/
    ├── auth.py           # Auth + User Management
    ├── styles.py         # Style CRUD + colorways/sizes/images
    ├── materials.py      # Materials
    ├── techpack.py       # Tech Pack + BOM
    ├── costing.py        # Costing + Vendor Quotes
    ├── samples.py        # Sample tracking
    ├── timeline.py       # Milestones
    ├── vendors.py        # Vendor registry
    ├── files.py          # File upload/download
    ├── comments.py       # Threaded comments (with selectinload fix)
    ├── activity.py       # Audit log (with selectinload fix)
    ├── organizations.py  # Multi-tenant org management
    ├── fabrics.py        # ERP: Fabric library catalog
    ├── fabric_orders.py  # ERP: Procurement + Goods Receipt
    ├── warehouse.py      # ERP: Inventory + Allocations
    ├── production.py     # ERP: Production orders + workflow
    ├── customer_orders.py # ERP: Customer order management
    ├── shipments.py      # ERP: Shipment + logistics
    ├── dashboard.py      # ERP: KPI data + chart data
    ├── search.py         # ERP: Global search + traceability
    └── notifications.py  # ERP: In-app notifications
```

### Frontend Structure
```
/app/frontend/src/
├── App.js             # All routes (PLM + ERP)
├── api/client.js      # Axios with credentials
├── contexts/AuthContext.jsx
├── components/layout/AppLayout.jsx  # Grouped nav sidebar + search
├── pages/
│   ├── Login.jsx
│   ├── ERPDashboard.jsx  # KPI + Recharts (default landing)
│   ├── Dashboard.jsx     # Style Library
│   ├── StyleCreate.jsx
│   ├── StyleDetail.jsx   # 10-tab vertical layout
│   ├── Admin.jsx
│   ├── Fabrics.jsx       # Fabric catalog CRUD
│   ├── FabricOrders.jsx  # PO management + Goods Receipt
│   ├── Warehouse.jsx     # Stock / Receipts / Allocations tabs
│   ├── Production.jsx    # Production order workflow
│   ├── CustomerOrders.jsx
│   ├── Shipments.jsx     # Shipment cards + status
│   └── Traceability.jsx  # Visual lifecycle timeline
```

---

## Database Schema (PostgreSQL)

### Multi-tenancy
- **organizations** — id, name, slug, plan (trial/pro/enterprise), settings JSONB

### All existing PLM tables (with org_id added):
users, styles, style_images, colorways, sizes, materials, tech_packs, bom_items, costings, vendor_quotes, samples, milestones, vendors, style_vendors, files, comments, activity_logs, login_attempts

### New ERP/WMS tables:
- **fabrics** — fabric catalog (code, name, type, composition, GSM, width)
- **fabric_orders** — procurement POs (ordered_qty, received_qty, status)
- **fabric_receipts** — goods-in records (batch, location, quality)
- **fabric_inventory** — running totals (total_received, allocated, used, available)
- **fabric_allocations** — fabric→style assignment with yield ratio
- **production_orders** — garment production (planned/cut/sewing/finished/rejected + workflow)
- **customer_orders** — order management (ordered/shipped, ETD/ETA)
- **shipments** — logistics (container, B/L, port-to-port, status workflow)
- **shipment_items** — multi-style per shipment
- **workflow_events** — state transition log (all entities)
- **notifications** — in-app alerts (shortage, delays, delivery)

---

## Core Workflow (End-to-End Traceability)
```
Fabric Order → Fabric Receipt → Warehouse Stock → Fabric Allocation
→ Production Order (planned→cutting→sewing→finishing→qc→completed)
→ Customer Order → Shipment → Delivered
```
Every stage is traceable via `/api/search/trace/{entity_type}/{entity_id}`

---

## User Roles & Permissions
| Role | Modules |
|------|---------|
| Admin | All modules + user management |
| Designer | PLM (styles, tech pack, samples) + view supply chain |
| Merchandiser | PLM + full supply chain + production + customer orders |
| Vendor | View-only assigned styles + comments |

---

## Implemented Features (v2.0)

### Multi-tenancy
- [x] organizations table with org seeding
- [x] org_id on all tables (migration runs at startup)
- [x] All API calls filtered by current_user.org_id
- [x] org_id in JWT payload

### ERP Dashboard
- [x] KPI cards: Fabric Orders, Shortage Alert, Active Production, Cutting Loss%, In Transit, Delivered
- [x] Recharts: Fabric bar chart, Production bar chart, Order status donut
- [x] Progress bars: completion rate, receipt rate, fulfillment rate
- [x] Active shipments tracker
- [x] Real-time shortage alert banner
- [x] Quick action links

### Supply Chain (Fabric Tracker)
- [x] Fabric Library (catalog with GSM, width, composition, supplier)
- [x] Fabric Orders (PO with quantity, unit price, expected delivery)
- [x] Goods Receipt (receive partial/full, warehouse location, quality check)
- [x] Inventory auto-update on receipt
- [x] Shortage detection (received < ordered)
- [x] Min stock level alerts → push notification

### Warehouse/Inventory
- [x] Real-time stock view (total/allocated/used/available)
- [x] 3-tab view: Stock, Receipts, Allocations
- [x] Fabric allocation to styles with over-allocation prevention
- [x] Yield ratio tracking (meters per garment)
- [x] Low stock warning banners

### Production Orders
- [x] Full workflow: planned→cutting→sewing→finishing→qc→completed→cancelled
- [x] Cutting loss calculation ((cut-finished)/cut × 100)
- [x] Fabric required vs consumed
- [x] Workflow event log per transition
- [x] High cutting loss notification (>10%)

### Customer Orders
- [x] Full order lifecycle (new→confirmed→in_production→ready→shipped→delivered)
- [x] Ordered vs shipped progress bar
- [x] ETD/ETA tracking
- [x] Linked to styles and production orders

### Shipments & Logistics
- [x] Shipment cards with container, B/L, port-to-port, carrier
- [x] Status workflow (draft→booked→in_transit→arrived→delivered)
- [x] Multi-style items per shipment
- [x] Auto-update customer order shipped_qty on delivery
- [x] Departure/arrival notifications

### Traceability
- [x] Visual timeline for fabrics (order→receipt→inventory→allocation)
- [x] Visual timeline for production orders (planned→workflow stages→customer orders)
- [x] Visual timeline for customer orders (placed→production→shipped→delivered)
- [x] Color-coded nodes (completed=black, active=blue, pending=grey, error=red)

### Notifications
- [x] In-app notification panel (bell icon with count)
- [x] Auto-created for: low stock, high cutting loss, shipment departed/delivered
- [x] Mark as read / mark all read
- [x] Org-scoped notifications

### PLM (from v1, preserved)
- [x] JWT auth with brute force protection
- [x] Style management with 10 vertical tabs
- [x] Materials, Tech Pack, BOM, Costing, Samples, Timeline, Vendors, Files, Comments, Activity

---

## Prioritized Backlog

### P0 (Production Critical)
- [ ] PostgreSQL persistence on restart (pg_ctl autostart)
- [ ] AWS S3 file storage
- [ ] Email notifications (SendGrid/SES) for shortage alerts
- [ ] Password reset flow

### P1 (High Business Value)
- [ ] Excel export for all data tables (openpyxl installed, API ready)
- [ ] PDF tech pack export
- [ ] Full-text search (PostgreSQL tsvector indexes)
- [ ] Vendor portal (separate login with restricted access)
- [ ] Bulk Excel import (styles, fabric orders, customer orders)
- [ ] Multi-tenant onboarding (new org registration flow)

### P2 (Future Roadmap)
- [ ] ERP (full): purchase orders, invoicing, payment tracking
- [ ] EDI integration (850 PO, 856 ASN, 810 Invoice)
- [ ] Elasticsearch for advanced search
- [ ] Real-time WebSocket notifications
- [ ] Barcode/QR scanning for warehouse
- [ ] Mobile-responsive UI improvements
- [ ] Analytics & reporting module

---

## Test Credentials
- Admin: admin@threadcore.com / admin123
- Organization: Line Apparel (org_id: 1)
- App URL: https://garment-command.preview.emergentagent.com
