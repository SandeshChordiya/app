from __future__ import annotations
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy import (
    String, Integer, Boolean, DateTime, Text, ForeignKey,
    Numeric, Date, UniqueConstraint
)
from sqlalchemy.dialects.postgresql import JSONB
from datetime import datetime, timezone
from typing import Optional, List
from database import Base


def utcnow():
    return datetime.now(timezone.utc)


# ─── Multi-tenancy ────────────────────────────────────────────────────────────

class Organization(Base):
    __tablename__ = "organizations"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255))
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    plan: Mapped[str] = mapped_column(String(50), default="trial")
    settings: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ─── PLM Existing Models (with org_id added) ─────────────────────────────────

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(255))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(50), default="designer")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    org_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("organizations.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    styles: Mapped[List["Style"]] = relationship("Style", back_populates="creator", foreign_keys="Style.created_by")
    comments: Mapped[List["Comment"]] = relationship("Comment", back_populates="author")
    activity_logs: Mapped[List["ActivityLog"]] = relationship("ActivityLog", back_populates="user")


class Style(Base):
    __tablename__ = "styles"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_number: Mapped[str] = mapped_column(String(100), index=True)
    name: Mapped[str] = mapped_column(String(255))
    season: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="draft")
    org_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("organizations.id"), nullable=True)
    created_by: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    creator: Mapped["User"] = relationship("User", back_populates="styles", foreign_keys=[created_by])
    images: Mapped[List["StyleImage"]] = relationship("StyleImage", back_populates="style", cascade="all, delete-orphan")
    colorways: Mapped[List["Colorway"]] = relationship("Colorway", back_populates="style", cascade="all, delete-orphan")
    sizes: Mapped[List["Size"]] = relationship("Size", back_populates="style", cascade="all, delete-orphan")
    materials: Mapped[List["Material"]] = relationship("Material", back_populates="style", cascade="all, delete-orphan")
    tech_pack: Mapped[Optional["TechPack"]] = relationship("TechPack", back_populates="style", uselist=False, cascade="all, delete-orphan")
    bom_items: Mapped[List["BomItem"]] = relationship("BomItem", back_populates="style", cascade="all, delete-orphan")
    costing: Mapped[Optional["Costing"]] = relationship("Costing", back_populates="style", uselist=False, cascade="all, delete-orphan")
    vendor_quotes: Mapped[List["VendorQuote"]] = relationship("VendorQuote", back_populates="style", cascade="all, delete-orphan")
    samples: Mapped[List["Sample"]] = relationship("Sample", back_populates="style", cascade="all, delete-orphan")
    milestones: Mapped[List["Milestone"]] = relationship("Milestone", back_populates="style", cascade="all, delete-orphan")
    style_vendors: Mapped[List["StyleVendor"]] = relationship("StyleVendor", back_populates="style", cascade="all, delete-orphan")
    files: Mapped[List["File"]] = relationship("File", back_populates="style", cascade="all, delete-orphan")
    comments: Mapped[List["Comment"]] = relationship("Comment", back_populates="style", cascade="all, delete-orphan")
    activity_logs: Mapped[List["ActivityLog"]] = relationship("ActivityLog", back_populates="style", cascade="all, delete-orphan")
    fabric_allocations: Mapped[List["FabricAllocation"]] = relationship("FabricAllocation", back_populates="style")
    production_orders: Mapped[List["ProductionOrder"]] = relationship("ProductionOrder", back_populates="style")
    customer_orders: Mapped[List["CustomerOrder"]] = relationship("CustomerOrder", back_populates="style")


class StyleImage(Base):
    __tablename__ = "style_images"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    url: Mapped[str] = mapped_column(String(1000))
    name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False)
    uploaded_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    style: Mapped["Style"] = relationship("Style", back_populates="images")


class Colorway(Base):
    __tablename__ = "colorways"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    name: Mapped[str] = mapped_column(String(100))
    color_code: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    style: Mapped["Style"] = relationship("Style", back_populates="colorways")


class Size(Base):
    __tablename__ = "sizes"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    name: Mapped[str] = mapped_column(String(50))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    style: Mapped["Style"] = relationship("Style", back_populates="sizes")


class Material(Base):
    __tablename__ = "materials"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    name: Mapped[str] = mapped_column(String(255))
    type: Mapped[str] = mapped_column(String(50), default="fabric")
    supplier: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    composition: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    weight: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    unit: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    quantity: Mapped[Optional[float]] = mapped_column(Numeric(10, 3), nullable=True)
    color: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    style: Mapped["Style"] = relationship("Style", back_populates="materials")
    bom_items: Mapped[List["BomItem"]] = relationship("BomItem", back_populates="material")


class TechPack(Base):
    __tablename__ = "tech_packs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"), unique=True)
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    construction_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    packaging_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    wash_care: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    measurements: Mapped[Optional[list]] = mapped_column(JSONB, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    style: Mapped["Style"] = relationship("Style", back_populates="tech_pack")


class BomItem(Base):
    __tablename__ = "bom_items"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    material_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("materials.id"), nullable=True)
    description: Mapped[str] = mapped_column(String(255))
    quantity: Mapped[Optional[float]] = mapped_column(Numeric(10, 3), nullable=True)
    unit: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    supplier: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    style: Mapped["Style"] = relationship("Style", back_populates="bom_items")
    material: Mapped[Optional["Material"]] = relationship("Material", back_populates="bom_items")


class Costing(Base):
    __tablename__ = "costings"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"), unique=True)
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    target_price: Mapped[Optional[float]] = mapped_column(Numeric(10, 2), nullable=True)
    final_cost: Mapped[Optional[float]] = mapped_column(Numeric(10, 2), nullable=True)
    currency: Mapped[str] = mapped_column(String(10), default="USD")
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    style: Mapped["Style"] = relationship("Style", back_populates="costing")


class Vendor(Base):
    __tablename__ = "vendors"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    name: Mapped[str] = mapped_column(String(255))
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    contact_person: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    country: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    user_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    style_vendors: Mapped[List["StyleVendor"]] = relationship("StyleVendor", back_populates="vendor")
    vendor_quotes: Mapped[List["VendorQuote"]] = relationship("VendorQuote", back_populates="vendor")


class VendorQuote(Base):
    __tablename__ = "vendor_quotes"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    vendor_id: Mapped[int] = mapped_column(Integer, ForeignKey("vendors.id"))
    quote_price: Mapped[Optional[float]] = mapped_column(Numeric(10, 2), nullable=True)
    currency: Mapped[str] = mapped_column(String(10), default="USD")
    lead_time_days: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    moq: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    style: Mapped["Style"] = relationship("Style", back_populates="vendor_quotes")
    vendor: Mapped["Vendor"] = relationship("Vendor", back_populates="vendor_quotes")


class Sample(Base):
    __tablename__ = "samples"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    stage: Mapped[str] = mapped_column(String(50))
    status: Mapped[str] = mapped_column(String(50), default="pending")
    sent_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    received_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    style: Mapped["Style"] = relationship("Style", back_populates="samples")


class Milestone(Base):
    __tablename__ = "milestones"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    name: Mapped[str] = mapped_column(String(255))
    due_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    completed_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="pending")
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    style: Mapped["Style"] = relationship("Style", back_populates="milestones")


class StyleVendor(Base):
    __tablename__ = "style_vendors"
    __table_args__ = (UniqueConstraint("style_id", "vendor_id"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    vendor_id: Mapped[int] = mapped_column(Integer, ForeignKey("vendors.id"))
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    role: Mapped[str] = mapped_column(String(50), default="primary")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    style: Mapped["Style"] = relationship("Style", back_populates="style_vendors")
    vendor: Mapped["Vendor"] = relationship("Vendor", back_populates="style_vendors")


class File(Base):
    __tablename__ = "files"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    name: Mapped[str] = mapped_column(String(255))
    original_name: Mapped[str] = mapped_column(String(255))
    path: Mapped[str] = mapped_column(String(1000))
    size: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    mime_type: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    version: Mapped[int] = mapped_column(Integer, default=1)
    entity_type: Mapped[str] = mapped_column(String(50), default="style")
    entity_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    uploaded_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    style: Mapped["Style"] = relationship("Style", back_populates="files")


class Comment(Base):
    __tablename__ = "comments"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    entity_type: Mapped[str] = mapped_column(String(50), default="style")
    entity_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    parent_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("comments.id"), nullable=True)
    content: Mapped[str] = mapped_column(Text)
    created_by: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    style: Mapped["Style"] = relationship("Style", back_populates="comments")
    author: Mapped["User"] = relationship("User", back_populates="comments")
    replies: Mapped[List["Comment"]] = relationship("Comment", foreign_keys=[parent_id])


class ActivityLog(Base):
    __tablename__ = "activity_logs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    style_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("styles.id"), nullable=True)
    org_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    action: Mapped[str] = mapped_column(String(50))
    entity_type: Mapped[str] = mapped_column(String(100))
    entity_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    old_values: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    new_values: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    style: Mapped[Optional["Style"]] = relationship("Style", back_populates="activity_logs")
    user: Mapped["User"] = relationship("User", back_populates="activity_logs")


class LoginAttempt(Base):
    __tablename__ = "login_attempts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    identifier: Mapped[str] = mapped_column(String(500), index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


# ─── ERP / WMS New Models ─────────────────────────────────────────────────────

class Fabric(Base):
    __tablename__ = "fabrics"
    __table_args__ = (UniqueConstraint("org_id", "fabric_code"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    fabric_code: Mapped[str] = mapped_column(String(100), index=True)
    name: Mapped[str] = mapped_column(String(255))
    type: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    composition: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    weight_gsm: Mapped[Optional[float]] = mapped_column(Numeric(10, 2), nullable=True)
    width_cm: Mapped[Optional[float]] = mapped_column(Numeric(10, 2), nullable=True)
    color: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    supplier: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    unit: Mapped[str] = mapped_column(String(20), default="meters")
    min_stock_level: Mapped[Optional[float]] = mapped_column(Numeric(10, 3), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    fabric_orders: Mapped[List["FabricOrder"]] = relationship("FabricOrder", back_populates="fabric")
    fabric_receipts: Mapped[List["FabricReceipt"]] = relationship("FabricReceipt", back_populates="fabric")
    inventory: Mapped[Optional["FabricInventory"]] = relationship("FabricInventory", back_populates="fabric", uselist=False)
    allocations: Mapped[List["FabricAllocation"]] = relationship("FabricAllocation", back_populates="fabric")


class FabricOrder(Base):
    __tablename__ = "fabric_orders"
    __table_args__ = (UniqueConstraint("org_id", "po_number"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    fabric_id: Mapped[int] = mapped_column(Integer, ForeignKey("fabrics.id"))
    po_number: Mapped[str] = mapped_column(String(100), index=True)
    supplier: Mapped[str] = mapped_column(String(255))
    ordered_qty: Mapped[float] = mapped_column(Numeric(10, 3))
    received_qty: Mapped[float] = mapped_column(Numeric(10, 3), default=0)
    unit: Mapped[str] = mapped_column(String(20), default="meters")
    unit_price: Mapped[Optional[float]] = mapped_column(Numeric(12, 4), nullable=True)
    currency: Mapped[str] = mapped_column(String(10), default="USD")
    order_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    expected_delivery: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    actual_delivery: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="pending")
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    fabric: Mapped["Fabric"] = relationship("Fabric", back_populates="fabric_orders")
    receipts: Mapped[List["FabricReceipt"]] = relationship("FabricReceipt", back_populates="fabric_order")


class FabricReceipt(Base):
    __tablename__ = "fabric_receipts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    fabric_order_id: Mapped[int] = mapped_column(Integer, ForeignKey("fabric_orders.id"))
    fabric_id: Mapped[int] = mapped_column(Integer, ForeignKey("fabrics.id"))
    received_qty: Mapped[float] = mapped_column(Numeric(10, 3))
    received_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    warehouse_location: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    batch_number: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    quality_status: Mapped[str] = mapped_column(String(50), default="pending")
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    received_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    fabric_order: Mapped["FabricOrder"] = relationship("FabricOrder", back_populates="receipts")
    fabric: Mapped["Fabric"] = relationship("Fabric", back_populates="fabric_receipts")


class FabricInventory(Base):
    __tablename__ = "fabric_inventory"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    fabric_id: Mapped[int] = mapped_column(Integer, ForeignKey("fabrics.id"), unique=True)
    total_received: Mapped[float] = mapped_column(Numeric(10, 3), default=0)
    allocated_qty: Mapped[float] = mapped_column(Numeric(10, 3), default=0)
    used_qty: Mapped[float] = mapped_column(Numeric(10, 3), default=0)
    warehouse_location: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    last_updated: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    fabric: Mapped["Fabric"] = relationship("Fabric", back_populates="inventory")


class FabricAllocation(Base):
    __tablename__ = "fabric_allocations"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    fabric_id: Mapped[int] = mapped_column(Integer, ForeignKey("fabrics.id"))
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    production_order_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("production_orders.id"), nullable=True)
    allocated_qty: Mapped[float] = mapped_column(Numeric(10, 3))
    used_qty: Mapped[float] = mapped_column(Numeric(10, 3), default=0)
    yield_ratio: Mapped[Optional[float]] = mapped_column(Numeric(8, 4), nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="reserved")
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    allocated_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    fabric: Mapped["Fabric"] = relationship("Fabric", back_populates="allocations")
    style: Mapped["Style"] = relationship("Style", back_populates="fabric_allocations")
    production_order: Mapped[Optional["ProductionOrder"]] = relationship("ProductionOrder", back_populates="fabric_allocations")


class ProductionOrder(Base):
    __tablename__ = "production_orders"
    __table_args__ = (UniqueConstraint("org_id", "order_number"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    order_number: Mapped[str] = mapped_column(String(100), index=True)
    planned_qty: Mapped[int] = mapped_column(Integer)
    cut_qty: Mapped[int] = mapped_column(Integer, default=0)
    sewing_qty: Mapped[int] = mapped_column(Integer, default=0)
    finished_qty: Mapped[int] = mapped_column(Integer, default=0)
    rejected_qty: Mapped[int] = mapped_column(Integer, default=0)
    yield_ratio: Mapped[Optional[float]] = mapped_column(Numeric(8, 4), nullable=True)
    fabric_required: Mapped[Optional[float]] = mapped_column(Numeric(10, 3), nullable=True)
    fabric_consumed: Mapped[Optional[float]] = mapped_column(Numeric(10, 3), nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="planned")
    start_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    end_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    style: Mapped["Style"] = relationship("Style", back_populates="production_orders")
    customer_orders: Mapped[List["CustomerOrder"]] = relationship("CustomerOrder", back_populates="production_order")
    fabric_allocations: Mapped[List["FabricAllocation"]] = relationship("FabricAllocation", back_populates="production_order")
    workflow_events: Mapped[List["WorkflowEvent"]] = relationship("WorkflowEvent", primaryjoin="and_(WorkflowEvent.entity_type=='production_order', foreign(WorkflowEvent.entity_id)==ProductionOrder.id)", viewonly=True)


class CustomerOrder(Base):
    __tablename__ = "customer_orders"
    __table_args__ = (UniqueConstraint("org_id", "order_number"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    order_number: Mapped[str] = mapped_column(String(100), index=True)
    customer_name: Mapped[str] = mapped_column(String(255))
    customer_contact: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    production_order_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("production_orders.id"), nullable=True)
    ordered_qty: Mapped[int] = mapped_column(Integer)
    shipped_qty: Mapped[int] = mapped_column(Integer, default=0)
    unit_price: Mapped[Optional[float]] = mapped_column(Numeric(10, 2), nullable=True)
    currency: Mapped[str] = mapped_column(String(10), default="USD")
    etd: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    eta: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="new")
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    style: Mapped["Style"] = relationship("Style", back_populates="customer_orders")
    production_order: Mapped[Optional["ProductionOrder"]] = relationship("ProductionOrder", back_populates="customer_orders")
    shipment_items: Mapped[List["ShipmentItem"]] = relationship("ShipmentItem", back_populates="customer_order")


class Shipment(Base):
    __tablename__ = "shipments"
    __table_args__ = (UniqueConstraint("org_id", "shipment_number"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    shipment_number: Mapped[str] = mapped_column(String(100), index=True)
    container_number: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    bill_of_lading: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    origin_port: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    destination_port: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    carrier: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    etd: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    eta: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    actual_departure: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    actual_arrival: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="draft")
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    items: Mapped[List["ShipmentItem"]] = relationship("ShipmentItem", back_populates="shipment", cascade="all, delete-orphan")


class ShipmentItem(Base):
    __tablename__ = "shipment_items"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    shipment_id: Mapped[int] = mapped_column(Integer, ForeignKey("shipments.id"))
    customer_order_id: Mapped[int] = mapped_column(Integer, ForeignKey("customer_orders.id"))
    style_id: Mapped[int] = mapped_column(Integer, ForeignKey("styles.id"))
    quantity: Mapped[int] = mapped_column(Integer)
    cartons: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    gross_weight_kg: Mapped[Optional[float]] = mapped_column(Numeric(10, 3), nullable=True)
    cbm: Mapped[Optional[float]] = mapped_column(Numeric(10, 4), nullable=True)

    shipment: Mapped["Shipment"] = relationship("Shipment", back_populates="items")
    customer_order: Mapped["CustomerOrder"] = relationship("CustomerOrder", back_populates="shipment_items")


class WorkflowEvent(Base):
    __tablename__ = "workflow_events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    entity_type: Mapped[str] = mapped_column(String(100))
    entity_id: Mapped[int] = mapped_column(Integer)
    from_status: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    to_status: Mapped[str] = mapped_column(String(50))
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    triggered_by: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    org_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id"))
    user_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    title: Mapped[str] = mapped_column(String(255))
    message: Mapped[str] = mapped_column(Text)
    type: Mapped[str] = mapped_column(String(50), default="info")
    entity_type: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    entity_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
