from __future__ import annotations
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy import (
    String, Integer, Boolean, DateTime, Text, ForeignKey,
    Numeric, Date, UniqueConstraint, JSON
)
from datetime import datetime, timezone
from typing import Optional, List
from base import Base


def utcnow():
    return datetime.now(timezone.utc)


# ─── Auth / Tenancy (unchanged) ───────────────────────────────────────────────

class Organization(Base):
    __tablename__ = "organizations"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    plan: Mapped[str] = mapped_column(String(50), default="trial")
    settings: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(255))
    password_hash: Mapped[str] = mapped_column(String(255))
    # Roles: admin | designer | pattern_maker | merchandiser | production | vendor
    role: Mapped[str] = mapped_column(String(50), default="designer")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    org_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("organizations.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class LoginAttempt(Base):
    __tablename__ = "login_attempts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    identifier: Mapped[str] = mapped_column(String(500), index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


# ─── Style Number Auto-Generation ─────────────────────────────────────────────

class StyleCounter(Base):
    """Per-season counter for generating style numbers like LA-SS26-001."""
    __tablename__ = "style_counters"
    __table_args__ = (UniqueConstraint("org_id", "season"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    season: Mapped[str] = mapped_column(String(20))
    counter: Mapped[int] = mapped_column(Integer, default=0)


# ─── Style Master (Core Entity) ───────────────────────────────────────────────

class StyleMaster(Base):
    __tablename__ = "style_masters"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    style_no: Mapped[str] = mapped_column(String(30), unique=True, index=True)  # LA-SS26-001
    style_name: Mapped[str] = mapped_column(String(255))
    season: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    customer: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    image_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="draft")  # draft | active | discontinued
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    created_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    bom_items: Mapped[List["BomItem"]] = relationship("BomItem", back_populates="style", cascade="all, delete-orphan")
    costing: Mapped[Optional["Costing"]] = relationship("Costing", back_populates="style", uselist=False, cascade="all, delete-orphan")
    orders: Mapped[List["Order"]] = relationship("Order", back_populates="style", cascade="all, delete-orphan")
    history: Mapped[List["ActivityHistory"]] = relationship("ActivityHistory", back_populates="style", cascade="all, delete-orphan")
    sales_orders: Mapped[List["SalesOrder"]] = relationship("SalesOrder", back_populates="style", cascade="all, delete-orphan")
    raw_materials: Mapped[List["InventoryRawMaterial"]] = relationship("InventoryRawMaterial", back_populates="style", cascade="all, delete-orphan")
    wip_inventory: Mapped[List["InventoryWIP"]] = relationship("InventoryWIP", back_populates="style", cascade="all, delete-orphan")
    finished_goods: Mapped[List["InventoryFinishedGoods"]] = relationship("InventoryFinishedGoods", back_populates="style", cascade="all, delete-orphan")


# ─── BOM / Trims ──────────────────────────────────────────────────────────────

class BomItem(Base):
    __tablename__ = "bom_items"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    style_no: Mapped[str] = mapped_column(String(30), ForeignKey("style_masters.style_no"))
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    item_type: Mapped[str] = mapped_column(String(50))  # fabric | trim | label | packaging
    item_name: Mapped[str] = mapped_column(String(255))
    supplier: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    cost: Mapped[Optional[float]] = mapped_column(Numeric(10, 4), nullable=True)
    quantity: Mapped[Optional[float]] = mapped_column(Numeric(10, 3), nullable=True)
    unit: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="pending")  # pending | approved | rejected
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    style: Mapped["StyleMaster"] = relationship("StyleMaster", back_populates="bom_items")


# ─── Costing ──────────────────────────────────────────────────────────────────

class Costing(Base):
    __tablename__ = "costings"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    style_no: Mapped[str] = mapped_column(String(30), ForeignKey("style_masters.style_no"), unique=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    fabric_cost: Mapped[Optional[float]] = mapped_column(Numeric(10, 4), nullable=True)
    trim_cost: Mapped[Optional[float]] = mapped_column(Numeric(10, 4), nullable=True)
    labor_cost: Mapped[Optional[float]] = mapped_column(Numeric(10, 4), nullable=True)
    overhead_cost: Mapped[Optional[float]] = mapped_column(Numeric(10, 4), nullable=True)
    total_cost: Mapped[Optional[float]] = mapped_column(Numeric(10, 4), nullable=True)
    currency: Mapped[str] = mapped_column(String(10), default="USD")
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    style: Mapped["StyleMaster"] = relationship("StyleMaster", back_populates="costing")


# ─── Orders ───────────────────────────────────────────────────────────────────

class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    order_id: Mapped[str] = mapped_column(String(50), unique=True, index=True)  # ORD-2026-001
    style_no: Mapped[str] = mapped_column(String(30), ForeignKey("style_masters.style_no"))
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    customer: Mapped[str] = mapped_column(String(255))
    order_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    planned_ship_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    ex_factory_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    destination: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    quantity: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(50), default="new")
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    style: Mapped["StyleMaster"] = relationship("StyleMaster", back_populates="orders")
    tracking: Mapped[List["ProductionTracking"]] = relationship("ProductionTracking", back_populates="order", cascade="all, delete-orphan", order_by="ProductionTracking.stage_order")


# ─── Stage Templates (Configurable) ──────────────────────────────────────────

class StageTemplate(Base):
    __tablename__ = "stage_templates"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    template_name: Mapped[str] = mapped_column(String(100))  # Garment Workflow | Fabric Workflow
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    stages: Mapped[list] = mapped_column(JSON)  # [{name, order, is_required, expected_days}]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


# ─── Production Tracking / WIP ────────────────────────────────────────────────

class ProductionTracking(Base):
    __tablename__ = "production_tracking"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    order_id: Mapped[int] = mapped_column(Integer, ForeignKey("orders.id"))
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    stage_name: Mapped[str] = mapped_column(String(100))
    stage_order: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(50), default="pending")
    # pending | submitted | approved | in_progress | completed | delayed
    planned_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    submission_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    approval_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    updated_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    order: Mapped["Order"] = relationship("Order", back_populates="tracking")



# ─── NEW: Inventory Models ────────────────────────────────────────────────────

class InventoryRawMaterial(Base):
    __tablename__ = "inventory_raw_materials"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    style_no: Mapped[str] = mapped_column(String(30), ForeignKey("style_masters.style_no"))
    item_name: Mapped[str] = mapped_column(String(255))
    item_type: Mapped[str] = mapped_column(String(50), default="fabric")
    color: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    size: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    warehouse_location: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    on_hand_qty: Mapped[float] = mapped_column(Numeric(12, 3), default=0)
    unit: Mapped[str] = mapped_column(String(30), default="meters")
    min_qty: Mapped[Optional[float]] = mapped_column(Numeric(12, 3), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    style: Mapped["StyleMaster"] = relationship("StyleMaster", back_populates="raw_materials")


class InventoryWIP(Base):
    __tablename__ = "inventory_wip"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    style_no: Mapped[str] = mapped_column(String(30), ForeignKey("style_masters.style_no"))
    order_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("orders.id"), nullable=True)
    stage: Mapped[str] = mapped_column(String(100))
    color: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    size: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    quantity: Mapped[int] = mapped_column(Integer, default=0)
    warehouse_location: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    style: Mapped["StyleMaster"] = relationship("StyleMaster", back_populates="wip_inventory")


class InventoryFinishedGoods(Base):
    __tablename__ = "inventory_finished_goods"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    style_no: Mapped[str] = mapped_column(String(30), ForeignKey("style_masters.style_no"))
    order_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("orders.id"), nullable=True)
    color: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    size: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    quantity: Mapped[int] = mapped_column(Integer, default=0)
    shipped_qty: Mapped[int] = mapped_column(Integer, default=0)
    warehouse_location: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    style: Mapped["StyleMaster"] = relationship("StyleMaster", back_populates="finished_goods")


class StockMovement(Base):
    __tablename__ = "stock_movements"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    style_no: Mapped[str] = mapped_column(String(30), ForeignKey("style_masters.style_no"))
    inventory_type: Mapped[str] = mapped_column(String(50))  # raw_material|wip|finished_goods
    movement_type: Mapped[str] = mapped_column(String(50))   # grn_in|consumption|production|adjustment|shipment|return
    quantity: Mapped[float] = mapped_column(Numeric(12, 3))
    color: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    size: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    reference_no: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ─── NEW: Sales Order ─────────────────────────────────────────────────────────

class SalesOrder(Base):
    __tablename__ = "sales_orders"
    __table_args__ = (UniqueConstraint("org_id", "so_number"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    so_number: Mapped[str] = mapped_column(String(50), index=True)  # SO-2026-001
    style_no: Mapped[str] = mapped_column(String(30), ForeignKey("style_masters.style_no"))
    customer: Mapped[str] = mapped_column(String(255))
    customer_contact: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    quantity: Mapped[int] = mapped_column(Integer)
    unit_price: Mapped[Optional[float]] = mapped_column(Numeric(10, 2), nullable=True)
    currency: Mapped[str] = mapped_column(String(10), default="USD")
    order_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    delivery_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    destination: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="draft")
    linked_order_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("orders.id"), nullable=True)
    invoice_data: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    style: Mapped["StyleMaster"] = relationship("StyleMaster", back_populates="sales_orders")


# ─── NEW: AI Chat ─────────────────────────────────────────────────────────────

class ChatSession(Base):
    __tablename__ = "chat_sessions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    session_id: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    messages: Mapped[List["ChatMessage"]] = relationship("ChatMessage", back_populates="session", cascade="all, delete-orphan", order_by="ChatMessage.created_at")


class ChatMessage(Base):
    __tablename__ = "chat_messages"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    session_id: Mapped[str] = mapped_column(String(100), ForeignKey("chat_sessions.session_id"))
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    role: Mapped[str] = mapped_column(String(20))  # user | assistant
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    session: Mapped["ChatSession"] = relationship("ChatSession", back_populates="messages")


# ─── Activity History (unified audit log) ────────────────────────────────────

class ActivityHistory(Base):
    __tablename__ = "activity_history"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    style_no: Mapped[Optional[str]] = mapped_column(String(30), ForeignKey("style_masters.style_no"), nullable=True)
    order_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("orders.id"), nullable=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    action: Mapped[str] = mapped_column(String(100))  # comment text or action name
    module: Mapped[str] = mapped_column(String(50), default="general")
    # design | costing | production | approval | bom | orders | general
    meta: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)  # extra data
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    style: Mapped[Optional["StyleMaster"]] = relationship("StyleMaster", back_populates="history")
    user: Mapped[Optional["User"]] = relationship("User", foreign_keys=[user_id])


# ─── Notifications ────────────────────────────────────────────────────────────

class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    user_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    title: Mapped[str] = mapped_column(String(255))
    message: Mapped[str] = mapped_column(Text)
    type: Mapped[str] = mapped_column(String(50), default="info")
    entity_type: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    entity_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
