from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Severity = Literal["Low", "Medium", "High", "Critical"]
IssueStatus = Literal["Open", "In Progress", "Resolved"]
Category = Literal["raw", "wip", "finished", "tool", "packaging"]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- auth ----------
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


# ---------- lookup tables ----------
class UserGroupOut(ORM):
    id: int
    name: str


class TaskGroupOut(ORM):
    task_type_id: int
    task_type_name: str
    task_type_details: str | None = None


class TaskGroupCreate(BaseModel):
    task_type_name: str = Field(min_length=1)
    task_type_details: str | None = None


# ---------- companies ----------
class CompanyBase(BaseModel):
    company_name: str = Field(min_length=1)
    contact_person: str | None = None
    email: str | None = None
    phone: str | None = None
    is_active: bool = True


class CompanyCreate(CompanyBase):
    pass


class CompanyUpdate(BaseModel):
    company_name: str | None = Field(default=None, min_length=1)
    contact_person: str | None = None
    email: str | None = None
    phone: str | None = None
    is_active: bool | None = None


class CompanyOut(CompanyBase, ORM):
    company_id: str
    created_at: datetime
    order_count: int = 0
    open_order_count: int = 0


# ---------- drawings ----------
class DrawingIn(BaseModel):
    drawing_name: str = Field(min_length=1)
    task_type_ids: list[int] = []


class DrawingCreate(DrawingIn):
    po_id: str


class DrawingUpdate(BaseModel):
    drawing_name: str | None = Field(default=None, min_length=1)
    dispatch: bool | None = None
    task_type_ids: list[int] | None = None


class DrawingOut(BaseModel):
    drawing_id: str
    po_id: str
    company_id: str
    company_name: str
    drawing_name: str
    dispatch: bool
    created_at: datetime
    deadline_date: date
    task_types: list[TaskGroupOut]
    task_total: int
    task_done: int
    progress: int


# ---------- purchase orders ----------
class PurchaseOrderCreate(BaseModel):
    company_id: str
    deadline_date: date
    price: float = Field(ge=0)
    notes: str | None = None
    drawings: list[DrawingIn] = []


class PurchaseOrderUpdate(BaseModel):
    company_id: str | None = None
    deadline_date: date | None = None
    price: float | None = Field(default=None, ge=0)
    notes: str | None = None
    status: bool | None = None


class PurchaseOrderOut(BaseModel):
    po_id: str
    company_id: str
    company_name: str
    deadline_date: date
    status: bool
    price: float
    notes: str | None
    created_at: datetime
    updated_at: datetime
    drawings_assigned: list[str]
    drawing_count: int
    dispatched_count: int
    task_total: int
    task_done: int
    progress: int


class PurchaseOrderDetail(PurchaseOrderOut):
    drawings: list[DrawingOut]


# ---------- users ----------
class UserCreate(BaseModel):
    username: str = Field(min_length=3)
    password: str = Field(min_length=6)
    user_group: int
    full_name: str | None = None
    email: str | None = None
    position: str | None = None
    phone_number: str | None = None
    is_active: bool = True


class UserUpdate(BaseModel):
    password: str | None = Field(default=None, min_length=6)
    user_group: int | None = None
    full_name: str | None = None
    email: str | None = None
    position: str | None = None
    phone_number: str | None = None
    is_active: bool | None = None


class UserOut(BaseModel):
    user_id: str
    username: str
    full_name: str | None
    email: str | None
    position: str | None
    phone_number: str | None
    is_active: bool
    user_group: int
    group_name: str
    created_at: datetime
    last_login: datetime | None
    open_tasks: int = 0


class MeOut(UserOut):
    permissions: list[str]


# ---------- inventory ----------
class InventoryBase(BaseModel):
    material_name: str = Field(min_length=1)
    material_qty: float = Field(default=0, ge=0)
    unit_price: float | None = Field(default=None, ge=0)
    reorder_level: float = Field(default=0, ge=0)
    category: Category = "raw"
    unit: str = "pcs"
    location: str | None = None


class InventoryCreate(InventoryBase):
    pass


class InventoryUpdate(BaseModel):
    material_name: str | None = Field(default=None, min_length=1)
    material_qty: float | None = Field(default=None, ge=0)
    unit_price: float | None = Field(default=None, ge=0)
    reorder_level: float | None = Field(default=None, ge=0)
    category: Category | None = None
    unit: str | None = None
    location: str | None = None


class InventoryAdjust(BaseModel):
    delta: float


class InventoryOut(BaseModel):
    material_id: str
    material_name: str
    material_qty: float
    unit_price: float | None
    reorder_level: float
    category: str
    unit: str
    location: str | None
    created_at: datetime
    updated_at: datetime
    stock_status: Literal["In Stock", "Low Stock", "Out of Stock"]
    stock_value: float


# ---------- tasks ----------
class TaskMaterialIn(BaseModel):
    material_id: str
    quantity: float = Field(gt=0)


class TaskMaterialOut(BaseModel):
    material_id: str
    material_name: str
    quantity_used: float
    unit: str


class TaskCreate(BaseModel):
    type_id: int
    user_id: str
    drawing_id: str
    due_date: date
    details: str | None = None
    materials: list[TaskMaterialIn] = []


class TaskUpdate(BaseModel):
    type_id: int | None = None
    user_id: str | None = None
    due_date: date | None = None
    details: str | None = None


class TaskStatusUpdate(BaseModel):
    status: bool


class TaskQA(BaseModel):
    passed: bool
    notes: str | None = None
    severity: Severity = "Medium"


class TaskOut(BaseModel):
    task_id: str
    type_id: int
    task_type_name: str
    user_id: str
    username: str
    user_full_name: str | None
    po_id: str
    drawing_id: str
    drawing_name: str
    company_name: str
    created_at: datetime
    due_date: date
    status: bool
    qa_status: bool
    details: str | None
    completed_at: datetime | None
    material_amount: float
    materials: list[TaskMaterialOut]
    is_overdue: bool


# ---------- quality ----------
class QualityIssueCreate(BaseModel):
    title: str = Field(min_length=1)
    description: str | None = None
    task_id: str | None = None
    drawing_id: str | None = None
    severity: Severity = "Medium"


class QualityIssueUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1)
    description: str | None = None
    severity: Severity | None = None
    status: IssueStatus | None = None


class QualityIssueOut(BaseModel):
    issue_id: str
    title: str
    description: str | None
    task_id: str | None
    drawing_id: str | None
    drawing_name: str | None
    reported_by: str | None
    reporter_name: str | None
    severity: str
    status: str
    created_at: datetime
    resolved_at: datetime | None
