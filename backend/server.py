from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
import os
import logging
from datetime import datetime, timezone

from database import init_db, AsyncSessionLocal
from core.auth import hash_password, verify_password
from models import Organization, User

from routers import auth, styles, materials, techpack, costing, samples, timeline, vendors, files, comments, activity
from routers import organizations, fabrics, fabric_orders, warehouse, production, customer_orders, shipments, dashboard, search, notifications

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(title="Line Apparel ERP + PLM", version="2.0.0")

FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3000")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = "/api"

# PLM Routers (existing)
app.include_router(auth.router, prefix=api)
app.include_router(styles.router, prefix=api)
app.include_router(materials.router, prefix=api)
app.include_router(techpack.router, prefix=api)
app.include_router(costing.router, prefix=api)
app.include_router(samples.router, prefix=api)
app.include_router(timeline.router, prefix=api)
app.include_router(vendors.router, prefix=api)
app.include_router(files.router, prefix=api)
app.include_router(comments.router, prefix=api)
app.include_router(activity.router, prefix=api)

# ERP Routers (new)
app.include_router(organizations.router, prefix=api)
app.include_router(fabrics.router, prefix=api)
app.include_router(fabric_orders.router, prefix=api)
app.include_router(warehouse.router, prefix=api)
app.include_router(production.router, prefix=api)
app.include_router(customer_orders.router, prefix=api)
app.include_router(shipments.router, prefix=api)
app.include_router(dashboard.router, prefix=api)
app.include_router(search.router, prefix=api)
app.include_router(notifications.router, prefix=api)


@app.get("/api/health")
async def health():
    return {"status": "ok", "version": "2.0.0", "timestamp": datetime.now(timezone.utc).isoformat()}


async def run_org_migration():
    """Idempotently add org_id column to existing tables"""
    tables = ["users", "styles", "style_images", "colorways", "sizes", "materials",
              "tech_packs", "bom_items", "costings", "vendor_quotes", "samples",
              "milestones", "vendors", "style_vendors", "files", "comments", "activity_logs"]
    async with AsyncSessionLocal() as db:
        try:
            async with db.begin():
                for table in tables:
                    await db.execute(text(f"""
                        DO $$ BEGIN
                            IF NOT EXISTS (
                                SELECT 1 FROM information_schema.columns
                                WHERE table_name='{table}' AND column_name='org_id'
                            ) THEN
                                ALTER TABLE {table} ADD COLUMN org_id INTEGER;
                            END IF;
                        END $$;
                    """))
            logger.info("org_id columns migration complete")
        except Exception as e:
            logger.error(f"Migration error: {e}")


async def seed_default_org_and_admin():
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@threadcore.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    async with AsyncSessionLocal() as db:
        try:
            from sqlalchemy import select

            # Create default org
            from models import Organization
            org_result = await db.execute(select(Organization).where(Organization.slug == "line-apparel"))
            org = org_result.scalar_one_or_none()
            if not org:
                org = Organization(name="Line Apparel", slug="line-apparel", plan="enterprise", is_active=True)
                db.add(org)
                await db.flush()
                await db.refresh(org)
                logger.info(f"Default org created: Line Apparel (id={org.id})")
            else:
                logger.info(f"Default org exists: id={org.id}")

            org_id = org.id

            # Seed admin user
            user_result = await db.execute(select(User).where(User.email == admin_email))
            user = user_result.scalar_one_or_none()
            if user is None:
                user = User(email=admin_email, name="Admin", password_hash=hash_password(admin_password), role="admin", is_active=True, org_id=org_id, created_at=datetime.now(timezone.utc))
                db.add(user)
                await db.flush()
                logger.info(f"Admin user created: {admin_email}")
            else:
                if not verify_password(admin_password, user.password_hash):
                    user.password_hash = hash_password(admin_password)
                if not user.org_id:
                    user.org_id = org_id
                await db.flush()

            # Assign all existing records without org_id to this org
            from sqlalchemy import text as sql_text
            tables_to_update = ["users", "styles", "materials", "vendors", "style_vendors",
                                "vendor_quotes", "samples", "milestones", "files", "comments", "activity_logs"]
            for table in tables_to_update:
                try:
                    await db.execute(sql_text(f"UPDATE {table} SET org_id = {org_id} WHERE org_id IS NULL"))
                except Exception:
                    pass

            await db.commit()
            logger.info("Seeding complete")
        except Exception as e:
            await db.rollback()
            logger.error(f"Seeding error: {e}")


@app.on_event("startup")
async def startup():
    await init_db()
    await run_org_migration()
    await seed_default_org_and_admin()
    logger.info("Line Apparel ERP+PLM v2.0 started")


@app.on_event("shutdown")
async def shutdown():
    logger.info("Shutting down")
