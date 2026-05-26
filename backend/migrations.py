"""Lightweight idempotent schema migrator.

Why this exists
---------------
We're temporarily on SQLite (single-file DB). When new columns are added to
ORM models we can't rely on `create_all` to ALTER existing tables. Alembic
would be overkill at this stage and we want migrations that ALSO work on
PostgreSQL when we cut over.

How it works
------------
- For each table, we introspect the live columns via the engine's
  reflection.
- We diff against ORM-declared columns on `Base.metadata`.
- Missing columns are issued as `ALTER TABLE ... ADD COLUMN ...` using
  SQLAlchemy's `CreateColumn` DDL — portable across SQLite and PostgreSQL.

This is run once at startup. New tables are still created by `create_all`.
"""
from __future__ import annotations
import logging
from sqlalchemy import inspect, text
from sqlalchemy.schema import CreateColumn
from base import Base

logger = logging.getLogger(__name__)


def _column_sql(dialect, column) -> str:
    """Generate `ADD COLUMN ...` SQL fragment for a single column."""
    return str(CreateColumn(column).compile(dialect=dialect))


async def apply_additive_migrations(engine) -> None:
    """ALTER existing tables to add any columns declared in ORM but missing in DB.

    Skips DROP/MODIFY operations (intentional — additive only, safer at runtime).
    Run-once-idempotent: rerunning is a no-op once columns exist.
    """
    import models  # noqa: F401 – ensure all models register

    async with engine.begin() as conn:
        def _sync(sync_conn):
            inspector = inspect(sync_conn)
            existing_tables = set(inspector.get_table_names())
            for table in Base.metadata.sorted_tables:
                if table.name not in existing_tables:
                    continue  # create_all will handle new tables
                existing_cols = {c["name"] for c in inspector.get_columns(table.name)}
                for col in table.columns:
                    if col.name in existing_cols:
                        continue
                    ddl = _column_sql(sync_conn.dialect, col)
                    try:
                        sync_conn.execute(text(f'ALTER TABLE "{table.name}" ADD COLUMN {ddl}'))
                        logger.info(f"Migration: added {table.name}.{col.name}")
                    except Exception as e:
                        # Some defaults may not be portable; fall back to nullable add
                        logger.warning(f"Migration retry for {table.name}.{col.name}: {e}")
                        try:
                            sync_conn.execute(text(
                                f'ALTER TABLE "{table.name}" ADD COLUMN "{col.name}" {col.type.compile(sync_conn.dialect)}'
                            ))
                            logger.info(f"Migration: added {table.name}.{col.name} (fallback)")
                        except Exception as e2:
                            logger.error(f"Migration FAILED for {table.name}.{col.name}: {e2}")

            # ─── Data backfills for newly-added columns ───
            _backfill_data(sync_conn)

        await conn.run_sync(_sync)


def _backfill_data(sync_conn) -> None:
    """One-shot idempotent backfills for columns that need historical defaults.

    SQLite ALTER TABLE ADD COLUMN does NOT backfill existing rows with the
    column default for some default expressions, so we set sane values
    explicitly. These statements are all idempotent (WHERE col IS NULL).
    """
    backfills = [
        # BomItem.section: legacy rows used item_type — copy across
        ("UPDATE bom_items SET section = item_type WHERE section IS NULL", "bom_items.section"),
        ("UPDATE bom_items SET wastage_pct = 0 WHERE wastage_pct IS NULL", "bom_items.wastage_pct"),
        ("UPDATE bom_items SET version = 1 WHERE version IS NULL", "bom_items.version"),
        # StyleMaster.sample_status: legacy rows default to not_started
        ("UPDATE style_masters SET sample_status = 'not_started' WHERE sample_status IS NULL", "style_masters.sample_status"),
    ]
    for sql, label in backfills:
        try:
            result = sync_conn.execute(text(sql))
            if result.rowcount > 0:
                logger.info(f"Backfill: {label} updated {result.rowcount} rows")
        except Exception as e:
            logger.warning(f"Backfill skipped for {label}: {e}")
