from pydantic import BaseModel, EmailStr, ConfigDict
from typing import Optional, List, Any
from datetime import datetime, date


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

class OrgOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    slug: str
    plan: str
    is_active: bool
    created_at: datetime


# ─── Style Master ─────────────────────────────────────────────────────────────

class StyleCreate(BaseModel):
    style_name: str
    season: str
    customer: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    image_url: Optional[str] = None

class StyleUpdate(BaseModel):
    style_name: Optional[str] = None
    season: Optional[str] = None
    customer: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    image_url: Optional[str] = None
    status: Optional[str] = None

class StyleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_no: str
    style_name: str
    season: Optional[str]
    customer: Optional[str]
    category: Optional[str]
    description: Optional[str]
    image_url: Optional[str]
    status: str
    org_id: int
    created_by: Optional[int]
    created_at: datetime
    updated_at: datetime


# ─── BOM ──────────────────────────────────────────────────────────────────────

class BomItemCreate(BaseModel):
    item_type: str  # fabric | trim | label | packaging
    item_name: str
    supplier: Optional[str] = None
    cost: Optional[float] = None
    quantity: Optional[float] = None
    unit: Optional[str] = None
    status: str = "pending"
    notes: Optional[str] = None

class BomItemUpdate(BaseModel):
    item_type: Optional[str] = None
    item_name: Optional[str] = None
    supplier: Optional[str] = None
    cost: Optional[float] = None
    quantity: Optional[float] = None
    unit: Optional[str] = None
    status: Optional[str] = None
    notes: Optional[str] = None

class BomItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_no: str
    item_type: str
    item_name: str
    supplier: Optional[str]
    cost: Optional[float]
    quantity: Optional[float]
    unit: Optional[str]
    status: str
    notes: Optional[str]
    created_at: datetime


# ─── Costing ──────────────────────────────────────────────────────────────────

class CostingUpdate(BaseModel):
    fabric_cost: Optional[float] = None
    trim_cost: Optional[float] = None
    labor_cost: Optional[float] = None
    overhead_cost: Optional[float] = None
    currency: Optional[str] = None
    notes: Optional[str] = None

class CostingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_no: str
    fabric_cost: Optional[float]
    trim_cost: Optional[float]
    labor_cost: Optional[float]
    overhead_cost: Optional[float]
    total_cost: Optional[float]
    currency: str
    notes: Optional[str]
    updated_at: datetime


# ─── Orders ───────────────────────────────────────────────────────────────────

class OrderCreate(BaseModel):
    style_no: str
    customer: str
    order_date: Optional[date] = None
    planned_ship_date: Optional[date] = None
    ex_factory_date: Optional[date] = None
    destination: Optional[str] = None
    quantity: int
    notes: Optional[str] = None
    template_id: Optional[int] = None  # Stage template to use

class OrderUpdate(BaseModel):
    customer: Optional[str] = None
    order_date: Optional[date] = None
    planned_ship_date: Optional[date] = None
    ex_factory_date: Optional[date] = None
    destination: Optional[str] = None
    quantity: Optional[int] = None
    status: Optional[str] = None
    notes: Optional[str] = None

class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    order_id: str
    style_no: str
    customer: str
    order_date: Optional[date]
    planned_ship_date: Optional[date]
    ex_factory_date: Optional[date]
    destination: Optional[str]
    quantity: int
    status: str
    notes: Optional[str]
    created_at: datetime
    updated_at: datetime
    style: Optional[StyleOut] = None


# ─── Production Tracking ──────────────────────────────────────────────────────

class TrackingUpdate(BaseModel):
    status: Optional[str] = None
    planned_date: Optional[date] = None
    submission_date: Optional[date] = None
    approval_date: Optional[date] = None
    remarks: Optional[str] = None

class TrackingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    order_id: int
    stage_name: str
    stage_order: int
    status: str
    planned_date: Optional[date]
    submission_date: Optional[date]
    approval_date: Optional[date]
    remarks: Optional[str]
    updated_by: Optional[int]
    created_at: datetime
    updated_at: datetime


# ─── Stage Templates ──────────────────────────────────────────────────────────

class StageTemplateCreate(BaseModel):
    template_name: str
    stages: List[dict]  # [{name, order, is_required, expected_days}]
    is_default: bool = False

class StageTemplateUpdate(BaseModel):
    template_name: Optional[str] = None
    stages: Optional[List[dict]] = None
    is_default: Optional[bool] = None

class StageTemplateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    template_name: str
    is_default: bool
    stages: List[Any]
    created_at: datetime
    updated_at: datetime


# ─── Activity History ─────────────────────────────────────────────────────────

class HistoryCreate(BaseModel):
    action: str
    module: str = "general"
    order_id: Optional[int] = None
    meta: Optional[dict] = None

class HistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    style_no: Optional[str]
    order_id: Optional[int]
    user_id: int
    action: str
    module: str
    meta: Optional[dict]
    created_at: datetime
    user: Optional[UserOut] = None


# ─── WIP Report Schemas ───────────────────────────────────────────────────────

class TrackingStageStatus(BaseModel):
    stage_name: str
    stage_order: int
    status: str
    submission_date: Optional[date]
    approval_date: Optional[date]
    planned_date: Optional[date]
    remarks: Optional[str]

class GarmentWIPRow(BaseModel):
    order_id: str
    style_no: str
    style_name: str
    customer: str
    order_date: Optional[date]
    planned_ship_date: Optional[date]
    ex_factory_date: Optional[date]
    destination: Optional[str]
    quantity: int
    overall_status: str   # On Track | At Risk | Delayed
    days_to_ship: Optional[int]
    stages: List[TrackingStageStatus]

class GarmentWIPReport(BaseModel):
    customer: str
    orders: List[GarmentWIPRow]
    total_orders: int
    delayed: int
    at_risk: int
    on_track: int


# ─── Notifications ────────────────────────────────────────────────────────────

class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    message: str
    type: str
    entity_type: Optional[str]
    entity_id: Optional[str]
    is_read: bool
    created_at: datetime
