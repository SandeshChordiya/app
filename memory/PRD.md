# ThreadCore PLM — Product Requirements Document

## Overview
A production-ready, cloud-based PLM (Product Lifecycle Management) system for the apparel industry. Style-centric architecture where each "Style" is the single source of truth.

**Tech Stack:** FastAPI + React + PostgreSQL + JWT Auth
**Status:** MVP Complete (April 2026)

---

## Architecture

### Backend
```
/app/backend/
├── server.py           # FastAPI app entry point + admin seeding
├── database.py         # SQLAlchemy async engine (PostgreSQL)
├── models.py           # All 18 ORM models
├── schemas.py          # All Pydantic request/response schemas
├── core/
│   ├── auth.py         # JWT, bcrypt, cookie management
│   └── deps.py         # get_current_user, require_roles, log_activity
└── routers/
    ├── auth.py         # Auth + User Management (Admin)
    ├── styles.py       # Style CRUD + colorways + sizes + images
    ├── materials.py    # Materials CRUD
    ├── techpack.py     # Tech pack + BOM
    ├── costing.py      # Costing + vendor quotes
    ├── samples.py      # Sample tracking (Proto→Fit→PP→Final)
    ├── timeline.py     # T&A milestones
    ├── vendors.py      # Vendor registry + style assignment
    ├── files.py        # File upload/download (local storage)
    ├── comments.py     # Threaded comments
    └── activity.py     # Activity audit log
```

### Frontend
```
/app/frontend/src/
├── App.js              # Router (protected routes)
├── api/client.js       # Axios instance with credentials
├── contexts/AuthContext.jsx
├── pages/
│   ├── Login.jsx
│   ├── Dashboard.jsx   # Style Library with search/filter
│   ├── StyleCreate.jsx
│   ├── StyleDetail.jsx # 10-tab vertical layout
│   └── Admin.jsx       # User management
└── components/
    ├── layout/AppLayout.jsx
    └── style-tabs/
        ├── OverviewTab.jsx
        ├── TechPackTab.jsx
        ├── MaterialsTab.jsx
        ├── CostingTab.jsx
        ├── SamplesTab.jsx
        ├── TimelineTab.jsx
        ├── VendorsTab.jsx
        ├── FilesTab.jsx
        ├── CommentsTab.jsx
        └── ActivityTab.jsx
```

---

## Database Schema (PostgreSQL)

### Core Tables
- **users** — id, email, name, password_hash, role, is_active, created_at
- **styles** — id, style_number, name, season, category, description, status, created_by, created_at, updated_at

### Style Sub-entities (all linked via style_id)
- **style_images** — URL-based images
- **colorways** — name, color_code
- **sizes** — name, sort_order
- **materials** — fabric/trim/label with supplier, composition, weight, qty
- **tech_packs** — construction_notes, packaging_notes, wash_care, measurements (JSONB)
- **bom_items** — Bill of Materials linked to materials
- **costings** — target_price, final_cost, currency, notes
- **vendor_quotes** — per-vendor RFQ quotes
- **samples** — Proto/Fit/PP/Final stages with status tracking
- **milestones** — T&A with due dates, completion tracking
- **vendors** — global vendor registry
- **style_vendors** — many-to-many style↔vendor assignment
- **files** — upload metadata with local disk storage
- **comments** — threaded (parent_id), linked to any entity
- **activity_logs** — full audit trail (action, entity_type, old/new JSONB)
- **login_attempts** — brute force protection

---

## User Roles
| Role | Permissions |
|------|-------------|
| Admin | Full access + user management |
| Designer | Create/edit styles, all sub-entities |
| Merchandiser | Create/edit styles, vendor assignment, costing |
| Vendor | View-only for assigned styles + comments |

---

## Implemented Features (MVP)
- [x] JWT auth with httpOnly cookies + brute force protection (15 min lockout)
- [x] Admin user seeded on startup
- [x] Role-based authorization on all endpoints
- [x] Style CRUD with search (ilike), filter by status/category/season
- [x] Colorways and Size Run management
- [x] Style image management (URL-based)
- [x] Materials (fabric/trim/label) with full metadata
- [x] Tech Pack with measurements table + BOM
- [x] Costing summary + vendor quote tracking (RFQ)
- [x] Sample tracking (Proto→Fit→PP→Final) with stage cards
- [x] Timeline milestones with overdue detection
- [x] Vendor registry + style assignment
- [x] File upload/download (local storage at /app/backend/uploads)
- [x] Threaded comments with replies + eager loading (selectinload)
- [x] Full activity audit log for every CRUD action
- [x] Admin panel for user management (CRUD)
- [x] Vertical tab layout on Style Detail page (10 tabs)
- [x] Global search bar in header
- [x] Collapsible sidebar

---

## Prioritized Backlog

### P0 (Critical for Production)
- [ ] PostgreSQL service persistence (start on server reboot)
- [ ] AWS S3 file storage (replace local disk)
- [ ] Email notifications for sample approval, milestone delays
- [ ] Proper password reset flow (email-based)

### P1 (High Value)
- [ ] Style number auto-generation (prefix + sequence)
- [ ] PDF tech pack export
- [ ] Vendor portal (separate login, restricted dashboard)
- [ ] Bulk import styles from Excel/CSV
- [ ] Style cloning / template styles

### P2 (Future)
- [ ] Elasticsearch integration for advanced search
- [ ] Multi-tenant support (org isolation)
- [ ] Real-time collaboration (WebSockets)
- [ ] API integrations (ERP, fabric libraries)
- [ ] Mobile-responsive improvements
- [ ] Custom fields per style/category

---

## Test Credentials
- Admin: admin@threadcore.com / admin123
- App URL: https://garment-command.preview.emergentagent.com
