from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import os
import logging
from datetime import datetime, timezone

from database import init_db, AsyncSessionLocal
from core.auth import hash_password, verify_password, _add_history

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(title="Line Apparel ERP + PLM", version="3.0.0")

FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3000")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Routers ──────────────────────────────────────────────────────────────────

from routers import auth as auth_router
from routers import styles, bom, costing, orders, production, stage_config, history, wip, notifications
from routers import inventory, sales_orders, ai_assistant
from routers import variants, measurements, imports as imports_router, techpack

api = "/api"
app.include_router(auth_router.router, prefix=api)
app.include_router(styles.router, prefix=api)
app.include_router(bom.router, prefix=api)
app.include_router(costing.router, prefix=api)
app.include_router(orders.router, prefix=api)
app.include_router(production.router, prefix=api)
app.include_router(stage_config.router, prefix=api)
app.include_router(history.router, prefix=api)
app.include_router(wip.router, prefix=api)
app.include_router(notifications.router, prefix=api)
app.include_router(inventory.router, prefix=api)
app.include_router(sales_orders.router, prefix=api)
app.include_router(ai_assistant.router, prefix=api)
app.include_router(variants.router, prefix=api)
app.include_router(measurements.router, prefix=api)
app.include_router(imports_router.router, prefix=api)
app.include_router(techpack.router, prefix=api)


@app.get("/api/health")
async def health():
    return {"status": "ok", "version": "3.0.0", "timestamp": datetime.now(timezone.utc).isoformat()}


# ─── Startup ──────────────────────────────────────────────────────────────────

async def _ensure_org(db):  # returns Organization instance
    from sqlalchemy import select
    from models import Organization
    r = await db.execute(select(Organization).where(Organization.slug == "line-apparel"))
    org = r.scalar_one_or_none()
    if not org:
        org = Organization(name="Line Apparel", slug="line-apparel", plan="enterprise", is_active=True)
        db.add(org)
        await db.flush()
        await db.refresh(org)
        logger.info(f"Org created: id={org.id}")
    return org


async def _ensure_admin(db, admin_email: str, admin_password: str, org_id: int) -> None:
    from sqlalchemy import select
    from models import User
    r = await db.execute(select(User).where(User.email == admin_email))
    user = r.scalar_one_or_none()
    if not user:
        db.add(User(email=admin_email, name="Admin", password_hash=hash_password(admin_password),
                    role="admin", is_active=True, org_id=org_id, created_at=datetime.now(timezone.utc)))
        await db.flush()
        logger.info(f"Admin seeded: {admin_email}")
    else:
        if not verify_password(admin_password, user.password_hash):
            user.password_hash = hash_password(admin_password)
        user.org_id = user.org_id or org_id
        await db.flush()


async def _seed_default_stage_templates(db, org_id: int) -> None:
    from sqlalchemy import select
    from models import StageTemplate
    from routers.stage_config import DEFAULT_GARMENT_TEMPLATE, DEFAULT_FABRIC_TEMPLATE
    existing = await db.execute(select(StageTemplate).where(StageTemplate.org_id == org_id))
    if existing.scalars().first():
        return
    for tmpl in [DEFAULT_GARMENT_TEMPLATE, DEFAULT_FABRIC_TEMPLATE]:
        db.add(StageTemplate(org_id=org_id, **tmpl))
    await db.flush()
    logger.info("Default stage templates seeded")


async def _migrate_styles(db, org_id: int) -> int:
    """Migrate styles from old schema. Returns count migrated."""
    from sqlalchemy import text, select
    from models import StyleMaster, StyleCounter, Costing
    migrated = 0
    try:
        rows = (await db.execute(
            text("SELECT id, style_number, name, season, category, description, created_by, created_at FROM styles LIMIT 500")
        )).fetchall()
        season_counters: dict[str, int] = {}
        for row in rows:
            season = row[3] or "MISC"
            season_counters[season] = season_counters.get(season, 0) + 1
            seq = season_counters[season]
            style_no = f"LA-{season}-{seq:03d}"
            ctr = (await db.execute(select(StyleCounter).where(StyleCounter.org_id == org_id, StyleCounter.season == season))).scalar_one_or_none()
            if not ctr:
                db.add(StyleCounter(org_id=org_id, season=season, counter=seq))
            else:
                ctr.counter = max(ctr.counter, seq)
            db.add(StyleMaster(style_no=style_no, style_name=row[2] or "Unnamed", season=row[3],
                               category=row[4], description=row[5], org_id=org_id, created_by=row[6],
                               created_at=row[8] if len(row) > 8 else datetime.now(timezone.utc), status="active"))
            db.add(Costing(style_no=style_no, org_id=org_id))
            migrated += 1
        await db.flush()
    except Exception as e:
        logger.warning(f"Style migration skipped: {e}")
    return migrated


async def _migrate_orders(db, org_id: int) -> int:
    """Migrate customer orders from old schema. Returns count migrated."""
    from sqlalchemy import text, select
    from models import StyleMaster, Order, ProductionTracking
    from routers.orders import DEFAULT_GARMENT_STAGES
    migrated = 0
    try:
        style_nos = [r[0] for r in (await db.execute(select(StyleMaster.style_no).where(StyleMaster.org_id == org_id))).all()]
        if not style_nos:
            return 0
        rows = (await db.execute(text("SELECT id, customer_name, ordered_qty, etd, eta, created_at FROM customer_orders LIMIT 200"))).fetchall()
        for i, row in enumerate(rows, 1):
            order = Order(order_id=f"ORD-{datetime.now(timezone.utc).year}-{i:03d}",
                          style_no=style_nos[0], org_id=org_id,
                          customer=row[1] or "Unknown", quantity=row[2] or 0,
                          planned_ship_date=row[3], created_at=row[5] or datetime.now(timezone.utc))
            db.add(order)
            await db.flush()
            for s in DEFAULT_GARMENT_STAGES:
                db.add(ProductionTracking(order_id=order.id, org_id=org_id, stage_name=s["name"], stage_order=s["order"]))
            migrated += 1
        await db.flush()
    except Exception as e:
        logger.warning(f"Order migration skipped: {e}")
    return migrated


async def _migrate_existing_data(db, org_id: int) -> None:
    """One-time migration: copy core data from old tables into new schema."""
    from sqlalchemy import select
    from models import StyleMaster
    if (await db.execute(select(StyleMaster).where(StyleMaster.org_id == org_id).limit(1))).scalar_one_or_none():
        return  # already migrated
    logger.info("Running one-time data migration…")
    styles = await _migrate_styles(db, org_id)
    orders = await _migrate_orders(db, org_id)
    logger.info(f"Migrated {styles} styles, {orders} orders")


async def seed():
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@threadcore.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    async with AsyncSessionLocal() as db:
        try:
            org = await _ensure_org(db)
            await _ensure_admin(db, admin_email, admin_password, org.id)
            await _seed_default_stage_templates(db, org.id)
            await _migrate_existing_data(db, org.id)
            await db.commit()
            logger.info("Startup seeding complete")
        except Exception as e:
            await db.rollback()
            logger.error(f"Seed error: {e}")


@app.on_event("startup")
async def startup():
    await init_db()
    await seed()
    logger.info("Line Apparel ERP+PLM v3.0 started")


@app.on_event("shutdown")
async def shutdown():
    logger.info("Shutting down")
