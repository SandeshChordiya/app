from pydantic import BaseModel, EmailStr, ConfigDict
from typing import Optional, List, Any
from datetime import datetime, date


# ─── Auth ────────────────────────────────────────────────────────────────────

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
    created_by: int
    created_at: datetime
    updated_at: datetime
    creator: Optional[UserOut] = None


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


# ─── Colorway ─────────────────────────────────────────────────────────────────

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


# ─── Size ─────────────────────────────────────────────────────────────────────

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


# ─── TechPack ─────────────────────────────────────────────────────────────────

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


# ─── BomItem ──────────────────────────────────────────────────────────────────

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
