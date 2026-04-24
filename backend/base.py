"""Shared SQLAlchemy declarative base.

Placed in its own module to break the circular import between
database.py (engine/session) and models.py (ORM models).
Both modules import from here instead of from each other.
"""
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass
