from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import os
import logging
from datetime import datetime, timezone

from database import init_db, get_db, AsyncSessionLocal
from core.auth import hash_password, verify_password
from models import User
from sqlalchemy import select

from routers import auth, styles, materials, techpack, costing, samples, timeline, vendors, files, comments, activity

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(title="ThreadCore PLM API", version="1.0.0")

# CORS
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3000")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routers
api_prefix = "/api"
app.include_router(auth.router, prefix=api_prefix)
app.include_router(styles.router, prefix=api_prefix)
app.include_router(materials.router, prefix=api_prefix)
app.include_router(techpack.router, prefix=api_prefix)
app.include_router(costing.router, prefix=api_prefix)
app.include_router(samples.router, prefix=api_prefix)
app.include_router(timeline.router, prefix=api_prefix)
app.include_router(vendors.router, prefix=api_prefix)
app.include_router(files.router, prefix=api_prefix)
app.include_router(comments.router, prefix=api_prefix)
app.include_router(activity.router, prefix=api_prefix)


@app.get("/api/health")
async def health():
    return {"status": "ok", "timestamp": datetime.now(timezone.utc).isoformat()}


async def seed_admin():
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@threadcore.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    async with AsyncSessionLocal() as db:
        try:
            result = await db.execute(select(User).where(User.email == admin_email))
            existing = result.scalar_one_or_none()
            if existing is None:
                admin = User(
                    email=admin_email,
                    name="Admin",
                    password_hash=hash_password(admin_password),
                    role="admin",
                    is_active=True,
                    created_at=datetime.now(timezone.utc),
                )
                db.add(admin)
                await db.commit()
                logger.info(f"Admin user seeded: {admin_email}")
            elif not verify_password(admin_password, existing.password_hash):
                existing.password_hash = hash_password(admin_password)
                await db.commit()
                logger.info("Admin password updated")
            else:
                logger.info("Admin user already exists")
        except Exception as e:
            logger.error(f"Error seeding admin: {e}")
            await db.rollback()


@app.on_event("startup")
async def startup():
    await init_db()
    await seed_admin()
    logger.info("ThreadCore PLM API started successfully")


@app.on_event("shutdown")
async def shutdown():
    logger.info("ThreadCore PLM API shutting down")
