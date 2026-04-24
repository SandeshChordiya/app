from pydantic import BaseModel, EmailStr, ConfigDict
from typing import Optional, List, Any
from datetime import datetime, date


# ─── Organization ─────────────────────────────────────────────────────────────

class OrgCreate(BaseModel):
    name: str
    slug: str
    plan: str = "trial"

class OrgOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    slug: str
    plan: str
    is_active: bool
    created_at: datetime


# ─── Auth ─────────────────────────────────────────────────────────────────────

class UserCreate(BaseModel):
    email: EmailStr
    name: str
    password: str
    role: str = "designer"

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    name: str
    role: str
    is_active: bool
    org_id: Optional[int]
    created_at: datetime

class UserUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None
    password: Optional[str] = None


# ─── Style ────────────────────────────────────────────────────────────────────

class StyleCreate(BaseModel):
    style_number: str
    name: str
    season: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    status: str = "draft"

class StyleUpdate(BaseModel):
    name: Optional[str] = None
    season: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None

class StyleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_number: str
    name: str
    season: Optional[str]
    category: Optional[str]
    description: Optional[str]
    status: str
    org_id: Optional[int]
    created_by: int
    created_at: datetime
    updated_at: datetime

class StyleMinimal(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_number: str
    name: str
    status: str


# ─── StyleImage ───────────────────────────────────────────────────────────────

class StyleImageCreate(BaseModel):
    url: str
    name: Optional[str] = None
    is_primary: bool = False

class StyleImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: int
    url: str
    name: Optional[str]
    is_primary: bool
    created_at: datetime


# ─── Colorway / Size ──────────────────────────────────────────────────────────

class ColorwayCreate(BaseModel):
    name: str
    color_code: Optional[str] = None

class ColorwayOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: int
    name: str
    color_code: Optional[str]
    created_at: datetime

class SizeCreate(BaseModel):
    name: str
    sort_order: int = 0

class SizeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: int
    name: str
    sort_order: int


# ─── Material ─────────────────────────────────────────────────────────────────

class MaterialCreate(BaseModel):
    name: str
    type: str = "fabric"
    supplier: Optional[str] = None
    composition: Optional[str] = None
    weight: Optional[str] = None
    unit: Optional[str] = None
    quantity: Optional[float] = None
    color: Optional[str] = None
    notes: Optional[str] = None

class MaterialUpdate(BaseModel):
    name: Optional[str] = None
    type: Optional[str] = None
    supplier: Optional[str] = None
    composition: Optional[str] = None
    weight: Optional[str] = None
    unit: Optional[str] = None
    quantity: Optional[float] = None
    color: Optional[str] = None
    notes: Optional[str] = None

class MaterialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: int
    name: str
    type: str
    supplier: Optional[str]
    composition: Optional[str]
    weight: Optional[str]
    unit: Optional[str]
    quantity: Optional[float]
    color: Optional[str]
    notes: Optional[str]
    created_at: datetime


# ─── TechPack / BOM ───────────────────────────────────────────────────────────

class TechPackUpdate(BaseModel):
    construction_notes: Optional[str] = None
    packaging_notes: Optional[str] = None
    wash_care: Optional[str] = None
    measurements: Optional[List[dict]] = None

class TechPackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: int
    construction_notes: Optional[str]
    packaging_notes: Optional[str]
    wash_care: Optional[str]
    measurements: Optional[List[Any]]
    updated_at: datetime

class BomItemCreate(BaseModel):
    description: str
    material_id: Optional[int] = None
    quantity: Optional[float] = None
    unit: Optional[str] = None
    supplier: Optional[str] = None
    notes: Optional[str] = None

class BomItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: int
    material_id: Optional[int]
    description: str
    quantity: Optional[float]
    unit: Optional[str]
    supplier: Optional[str]
    notes: Optional[str]


# ─── Costing ──────────────────────────────────────────────────────────────────

class CostingUpdate(BaseModel):
    target_price: Optional[float] = None
    final_cost: Optional[float] = None
    currency: Optional[str] = None
    notes: Optional[str] = None

class CostingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: int
    target_price: Optional[float]
    final_cost: Optional[float]
    currency: str
    notes: Optional[str]
    updated_at: datetime


# ─── Vendor ───────────────────────────────────────────────────────────────────

class VendorCreate(BaseModel):
    name: str
    email: Optional[str] = None
    contact_person: Optional[str] = None
    country: Optional[str] = None
    category: Optional[str] = None

class VendorUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    contact_person: Optional[str] = None
    country: Optional[str] = None
    category: Optional[str] = None

class VendorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: Optional[str]
    contact_person: Optional[str]
    country: Optional[str]
    category: Optional[str]
    created_at: datetime

class StyleVendorCreate(BaseModel):
    vendor_id: int
    role: str = "primary"

class StyleVendorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: int
    vendor_id: int
    role: str
    created_at: datetime
    vendor: Optional[VendorOut] = None


# ─── VendorQuote ──────────────────────────────────────────────────────────────

class VendorQuoteCreate(BaseModel):
    vendor_id: int
    quote_price: Optional[float] = None
    currency: str = "USD"
    lead_time_days: Optional[int] = None
    moq: Optional[int] = None
    notes: Optional[str] = None
    status: str = "pending"

class VendorQuoteUpdate(BaseModel):
    quote_price: Optional[float] = None
    currency: Optional[str] = None
    lead_time_days: Optional[int] = None
    moq: Optional[int] = None
    notes: Optional[str] = None
    status: Optional[str] = None

class VendorQuoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: int
    vendor_id: int
    quote_price: Optional[float]
    currency: str
    lead_time_days: Optional[int]
    moq: Optional[int]
    notes: Optional[str]
    status: str
    created_at: datetime


# ─── Sample ───────────────────────────────────────────────────────────────────

class SampleCreate(BaseModel):
    stage: str
    status: str = "pending"
    sent_date: Optional[date] = None
    received_date: Optional[date] = None
    notes: Optional[str] = None

class SampleUpdate(BaseModel):
    status: Optional[str] = None
    sent_date: Optional[date] = None
    received_date: Optional[date] = None
    notes: Optional[str] = None

class SampleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: int
    stage: str
    status: str
    sent_date: Optional[date]
    received_date: Optional[date]
    notes: Optional[str]
    created_by: Optional[int]
    created_at: datetime
    updated_at: datetime


# ─── Milestone ────────────────────────────────────────────────────────────────

class MilestoneCreate(BaseModel):
    name: str
    due_date: Optional[date] = None
    status: str = "pending"
    notes: Optional[str] = None

class MilestoneUpdate(BaseModel):
    name: Optional[str] = None
    due_date: Optional[date] = None
    completed_date: Optional[date] = None
    status: Optional[str] = None
    notes: Optional[str] = None

class MilestoneOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: int
    name: str
    due_date: Optional[date]
    completed_date: Optional[date]
    status: str
    notes: Optional[str]
    created_at: datetime


# ─── File ─────────────────────────────────────────────────────────────────────

class FileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: int
    name: str
    original_name: str
    size: Optional[int]
    mime_type: Optional[str]
    version: int
    entity_type: str
    entity_id: Optional[int]
    uploaded_by: Optional[int]
    created_at: datetime


# ─── Comment ──────────────────────────────────────────────────────────────────

class CommentCreate(BaseModel):
    content: str
    entity_type: str = "style"
    entity_id: Optional[int] = None
    parent_id: Optional[int] = None

class CommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: int
    entity_type: str
    entity_id: Optional[int]
    parent_id: Optional[int]
    content: str
    created_by: int
    created_at: datetime
    updated_at: datetime
    author: Optional[UserOut] = None
    replies: Optional[List["CommentOut"]] = None

CommentOut.model_rebuild()


# ─── ActivityLog ──────────────────────────────────────────────────────────────

class ActivityLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_id: Optional[int]
    user_id: int
    action: str
    entity_type: str
    entity_id: Optional[int]
    old_values: Optional[dict]
    new_values: Optional[dict]
    created_at: datetime
    user: Optional[UserOut] = None


# ─── ERP: Fabric Library ──────────────────────────────────────────────────────

class FabricCreate(BaseModel):
    fabric_code: str
    name: str
    type: Optional[str] = None
    composition: Optional[str] = None
    weight_gsm: Optional[float] = None
    width_cm: Optional[float] = None
    color: Optional[str] = None
    supplier: Optional[str] = None
    unit: str = "meters"
    min_stock_level: Optional[float] = None
    notes: Optional[str] = None

class FabricUpdate(BaseModel):
    name: Optional[str] = None
    type: Optional[str] = None
    composition: Optional[str] = None
    weight_gsm: Optional[float] = None
    width_cm: Optional[float] = None
    color: Optional[str] = None
    supplier: Optional[str] = None
    unit: Optional[str] = None
    min_stock_level: Optional[float] = None
    notes: Optional[str] = None

class FabricOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    org_id: int
    fabric_code: str
    name: str
    type: Optional[str]
    composition: Optional[str]
    weight_gsm: Optional[float]
    width_cm: Optional[float]
    color: Optional[str]
    supplier: Optional[str]
    unit: str
    min_stock_level: Optional[float]
    notes: Optional[str]
    created_at: datetime


# ─── ERP: Fabric Orders ───────────────────────────────────────────────────────

class FabricOrderCreate(BaseModel):
    fabric_id: int
    po_number: str
    supplier: str
    ordered_qty: float
    unit: str = "meters"
    unit_price: Optional[float] = None
    currency: str = "USD"
    order_date: Optional[date] = None
    expected_delivery: Optional[date] = None
    notes: Optional[str] = None

class FabricOrderUpdate(BaseModel):
    supplier: Optional[str] = None
    ordered_qty: Optional[float] = None
    unit_price: Optional[float] = None
    expected_delivery: Optional[date] = None
    actual_delivery: Optional[date] = None
    status: Optional[str] = None
    notes: Optional[str] = None

class FabricOrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    org_id: int
    fabric_id: int
    po_number: str
    supplier: str
    ordered_qty: float
    received_qty: float
    unit: str
    unit_price: Optional[float]
    currency: str
    order_date: Optional[date]
    expected_delivery: Optional[date]
    actual_delivery: Optional[date]
    status: str
    notes: Optional[str]
    created_at: datetime
    updated_at: datetime
    fabric: Optional[FabricOut] = None


# ─── ERP: Fabric Receipts ─────────────────────────────────────────────────────

class FabricReceiptCreate(BaseModel):
    fabric_order_id: int
    received_qty: float
    received_date: Optional[date] = None
    warehouse_location: Optional[str] = None
    batch_number: Optional[str] = None
    quality_status: str = "pending"
    notes: Optional[str] = None

class FabricReceiptOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    org_id: int
    fabric_order_id: int
    fabric_id: int
    received_qty: float
    received_date: Optional[date]
    warehouse_location: Optional[str]
    batch_number: Optional[str]
    quality_status: str
    notes: Optional[str]
    created_at: datetime


# ─── ERP: Fabric Inventory ────────────────────────────────────────────────────

class FabricInventoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    org_id: int
    fabric_id: int
    total_received: float
    allocated_qty: float
    used_qty: float
    warehouse_location: Optional[str]
    last_updated: datetime
    fabric: Optional[FabricOut] = None


# ─── ERP: Fabric Allocation ───────────────────────────────────────────────────

class FabricAllocationCreate(BaseModel):
    fabric_id: int
    style_id: int
    production_order_id: Optional[int] = None
    allocated_qty: float
    yield_ratio: Optional[float] = None
    notes: Optional[str] = None

class FabricAllocationUpdate(BaseModel):
    used_qty: Optional[float] = None
    status: Optional[str] = None
    notes: Optional[str] = None

class FabricAllocationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    org_id: int
    fabric_id: int
    style_id: int
    production_order_id: Optional[int]
    allocated_qty: float
    used_qty: float
    yield_ratio: Optional[float]
    status: str
    notes: Optional[str]
    created_at: datetime
    updated_at: datetime
    fabric: Optional[FabricOut] = None
    style: Optional[StyleMinimal] = None


# ─── ERP: Production Orders ───────────────────────────────────────────────────

class ProductionOrderCreate(BaseModel):
    style_id: int
    order_number: str
    planned_qty: int
    yield_ratio: Optional[float] = None
    fabric_required: Optional[float] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    notes: Optional[str] = None

class ProductionOrderUpdate(BaseModel):
    planned_qty: Optional[int] = None
    cut_qty: Optional[int] = None
    sewing_qty: Optional[int] = None
    finished_qty: Optional[int] = None
    rejected_qty: Optional[int] = None
    fabric_consumed: Optional[float] = None
    status: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    notes: Optional[str] = None

class ProductionOrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    org_id: int
    style_id: int
    order_number: str
    planned_qty: int
    cut_qty: int
    sewing_qty: int
    finished_qty: int
    rejected_qty: int
    yield_ratio: Optional[float]
    fabric_required: Optional[float]
    fabric_consumed: Optional[float]
    status: str
    start_date: Optional[date]
    end_date: Optional[date]
    notes: Optional[str]
    created_at: datetime
    updated_at: datetime
    style: Optional[StyleMinimal] = None


# ─── ERP: Customer Orders ─────────────────────────────────────────────────────

class CustomerOrderCreate(BaseModel):
    order_number: str
    customer_name: str
    customer_contact: Optional[str] = None
    style_id: int
    production_order_id: Optional[int] = None
    ordered_qty: int
    unit_price: Optional[float] = None
    currency: str = "USD"
    etd: Optional[date] = None
    eta: Optional[date] = None
    notes: Optional[str] = None

class CustomerOrderUpdate(BaseModel):
    customer_name: Optional[str] = None
    customer_contact: Optional[str] = None
    production_order_id: Optional[int] = None
    ordered_qty: Optional[int] = None
    shipped_qty: Optional[int] = None
    unit_price: Optional[float] = None
    etd: Optional[date] = None
    eta: Optional[date] = None
    status: Optional[str] = None
    notes: Optional[str] = None

class CustomerOrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    org_id: int
    order_number: str
    customer_name: str
    customer_contact: Optional[str]
    style_id: int
    production_order_id: Optional[int]
    ordered_qty: int
    shipped_qty: int
    unit_price: Optional[float]
    currency: str
    etd: Optional[date]
    eta: Optional[date]
    status: str
    notes: Optional[str]
    created_at: datetime
    updated_at: datetime
    style: Optional[StyleMinimal] = None


# ─── ERP: Shipments ───────────────────────────────────────────────────────────

class ShipmentCreate(BaseModel):
    shipment_number: str
    container_number: Optional[str] = None
    bill_of_lading: Optional[str] = None
    origin_port: Optional[str] = None
    destination_port: Optional[str] = None
    carrier: Optional[str] = None
    etd: Optional[date] = None
    eta: Optional[date] = None
    notes: Optional[str] = None

class ShipmentUpdate(BaseModel):
    container_number: Optional[str] = None
    bill_of_lading: Optional[str] = None
    origin_port: Optional[str] = None
    destination_port: Optional[str] = None
    carrier: Optional[str] = None
    etd: Optional[date] = None
    eta: Optional[date] = None
    actual_departure: Optional[date] = None
    actual_arrival: Optional[date] = None
    status: Optional[str] = None
    notes: Optional[str] = None

class ShipmentItemCreate(BaseModel):
    customer_order_id: int
    style_id: int
    quantity: int
    cartons: Optional[int] = None
    gross_weight_kg: Optional[float] = None
    cbm: Optional[float] = None

class ShipmentItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    shipment_id: int
    customer_order_id: int
    style_id: int
    quantity: int
    cartons: Optional[int]
    gross_weight_kg: Optional[float]
    cbm: Optional[float]
    style: Optional[StyleMinimal] = None

class ShipmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    org_id: int
    shipment_number: str
    container_number: Optional[str]
    bill_of_lading: Optional[str]
    origin_port: Optional[str]
    destination_port: Optional[str]
    carrier: Optional[str]
    etd: Optional[date]
    eta: Optional[date]
    actual_departure: Optional[date]
    actual_arrival: Optional[date]
    status: str
    notes: Optional[str]
    created_at: datetime
    updated_at: datetime
    items: Optional[List[ShipmentItemOut]] = None


# ─── Workflow ─────────────────────────────────────────────────────────────────

class WorkflowEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    entity_type: str
    entity_id: int
    from_status: Optional[str]
    to_status: str
    notes: Optional[str]
    triggered_by: int
    created_at: datetime


# ─── Notifications ────────────────────────────────────────────────────────────

class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    org_id: int
    user_id: Optional[int]
    title: str
    message: str
    type: str
    entity_type: Optional[str]
    entity_id: Optional[int]
    is_read: bool
    created_at: datetime
