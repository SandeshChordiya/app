from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
import os
from typing import AsyncGenerator

# Import Base from the dedicated base module to avoid circular imports.
# models.py also imports from base.py, so no import cycle exists.
from base import Base  # noqa: F401 – re-exported so callers can still do `from database import Base`

DATABASE_URL = os.environ["DATABASE_URL"]

# SQLite needs check_same_thread=False; PostgreSQL needs pool_pre_ping=True
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_async_engine(DATABASE_URL, echo=False, connect_args=connect_args)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


async def init_db():
    """Create all tables that are registered on Base.metadata, then apply
    additive column migrations.

    Importing models here (inside the function) is intentional: it registers
    all ORM models on Base.metadata before create_all() runs, while avoiding
    a module-level circular import.
    """
    import models  # noqa: F401 – side-effect: registers all ORM models
    from migrations import apply_additive_migrations
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await apply_additive_migrations(engine)
