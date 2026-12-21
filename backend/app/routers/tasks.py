from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import schemas
from app.database import get_db
from app.models import Drawing, InventoryItem, PurchaseOrder, QualityIssue, Task, TaskGroup, TaskMaterial, User
from app.security import forbidden, get_current_user, has_permission, require
from app.serializers import task_out

router = APIRouter(prefix="/api/tasks", tags=["tasks"])

TASK_LOAD = (
    selectinload(Task.task_type),
    selectinload(Task.user),
    selectinload(Task.drawing),
    selectinload(Task.purchase_order).selectinload(PurchaseOrder.company),
    selectinload(Task.materials).selectinload(TaskMaterial.material),
)


def _load(db: Session, task_id: str) -> Task:
    t = db.scalar(select(Task).options(*TASK_LOAD).where(Task.task_id == task_id))
    if not t:
        raise HTTPException(404, "Task not found")
    return t


def _check_refs(db: Session, type_id: int | None = None, user_id: str | None = None) -> None:
    if type_id is not None and not db.get(TaskGroup, type_id):
        raise HTTPException(422, "Unknown task type")
    if user_id is not None:
        u = db.get(User, user_id)
        if not u or not u.is_active:
            raise HTTPException(422, "Unknown or inactive user")


@router.get("", response_model=list[schemas.TaskOut])
def list_tasks(
    mine: bool = False,
    user_id: str | None = None,
    status: bool | None = None,
    awaiting_qa: bool = False,
    po_id: str | None = None,
    drawing_id: str | None = None,
    db: Session = Depends(get_db),
    current: User = Depends(get_current_user),
):
    q = select(Task).options(*TASK_LOAD).order_by(Task.due_date, Task.task_id)
    if not has_permission(current, "production.view"):
        # without production access people only ever see their own tasks
        mine, user_id = True, None
    if mine:
        q = q.where(Task.user_id == current.user_id)
    elif user_id:
        q = q.where(Task.user_id == user_id)
    if status is not None:
        q = q.where(Task.status.is_(status))
    if awaiting_qa:
        q = q.where(Task.status.is_(True), Task.qa_status.is_(False))
    if po_id:
        q = q.where(Task.po_id == po_id)
    if drawing_id:
        q = q.where(Task.drawing_id == drawing_id)
    return [task_out(t) for t in db.scalars(q)]


@router.get("/{task_id}", response_model=schemas.TaskOut)
def get_task(task_id: str, db: Session = Depends(get_db), current: User = Depends(get_current_user)):
    t = _load(db, task_id)
    if t.user_id != current.user_id and not has_permission(current, "production.view"):
        raise forbidden(current, "production.view")
    return task_out(t)


@router.post("", response_model=schemas.TaskOut, status_code=201)
def create_task(body: schemas.TaskCreate, db: Session = Depends(get_db), _: User = Depends(require("tasks.manage"))):
    drawing = db.get(Drawing, body.drawing_id)
    if not drawing:
        raise HTTPException(422, "Unknown drawing")
    _check_refs(db, body.type_id, body.user_id)

    task = Task(
        type_id=body.type_id,
        user_id=body.user_id,
        po_id=drawing.po_id,
        drawing_id=drawing.drawing_id,
        due_date=body.due_date,
        details=body.details,
    )
    db.add(task)
    db.flush()

    # Issue materials from inventory (stock is deducted; returned if the task is deleted)
    total = Decimal(0)
    merged: dict[str, Decimal] = {}
    for m in body.materials:
        merged[m.material_id] = merged.get(m.material_id, Decimal(0)) + Decimal(str(m.quantity))
    for material_id, qty in merged.items():
        item = db.get(InventoryItem, material_id, with_for_update=True)
        if not item:
            raise HTTPException(422, f"Unknown material {material_id}")
        if item.material_qty < qty:
            raise HTTPException(
                409, f"Not enough {item.material_name} in stock ({item.material_qty} {item.unit} available)"
            )
        item.material_qty -= qty
        db.add(TaskMaterial(task_id=task.task_id, material_id=material_id, quantity_used=qty))
        total += qty
    task.materials_assigned = list(merged.keys())
    task.material_amount = total
    db.commit()
    return task_out(_load(db, task.task_id))


@router.patch("/{task_id}", response_model=schemas.TaskOut)
def update_task(task_id: str, body: schemas.TaskUpdate, db: Session = Depends(get_db), _: User = Depends(require("tasks.manage"))):
    task = db.get(Task, task_id)
    if not task:
        raise HTTPException(404, "Task not found")
    data = body.model_dump(exclude_unset=True)
    _check_refs(db, data.get("type_id"), data.get("user_id"))
    for k, v in data.items():
        setattr(task, k, v)
    db.commit()
    db.expire_all()
    return task_out(_load(db, task_id))


@router.post("/{task_id}/status", response_model=schemas.TaskOut)
def set_task_status(
    task_id: str, body: schemas.TaskStatusUpdate, db: Session = Depends(get_db), current: User = Depends(get_current_user)
):
    task = db.get(Task, task_id)
    if not task:
        raise HTTPException(404, "Task not found")
    # workers may only change their own tasks; supervisors may change anyone's
    if task.user_id != current.user_id and not has_permission(current, "tasks.update_any"):
        raise forbidden(current, "tasks.update_any")
    if task.qa_status and not has_permission(current, "tasks.update_any"):
        raise HTTPException(409, "This task has passed QA and can only be reopened by a supervisor.")
    task.status = body.status
    task.completed_at = datetime.now() if body.status else None
    if not body.status:
        task.qa_status = False
    db.commit()
    db.expire_all()
    return task_out(_load(db, task_id))


@router.post("/{task_id}/qa", response_model=schemas.TaskOut)
def quality_check(task_id: str, body: schemas.TaskQA, db: Session = Depends(get_db), current: User = Depends(require("tasks.inspect"))):
    """Inspect a completed task. Passing marks it QA-approved; failing logs a quality
    issue and sends the task back to the worker."""
    task = db.scalar(select(Task).options(*TASK_LOAD).where(Task.task_id == task_id))
    if not task:
        raise HTTPException(404, "Task not found")
    if not task.status:
        raise HTTPException(409, "Only completed tasks can be inspected")
    if body.passed:
        task.qa_status = True
    else:
        task.qa_status = False
        task.status = False
        task.completed_at = None
        db.add(
            QualityIssue(
                title=f"QA rejected: {task.task_type.task_type_name} on {task.drawing.drawing_name}",
                description=body.notes,
                task_id=task.task_id,
                drawing_id=task.drawing_id,
                reported_by=current.user_id,
                severity=body.severity,
            )
        )
    db.commit()
    db.expire_all()
    return task_out(_load(db, task_id))


@router.delete("/{task_id}", status_code=204)
def delete_task(task_id: str, db: Session = Depends(get_db), _: User = Depends(require("tasks.manage"))):
    task = db.scalar(select(Task).options(selectinload(Task.materials)).where(Task.task_id == task_id))
    if not task:
        raise HTTPException(404, "Task not found")
    for m in task.materials:  # return unused stock
        item = db.get(InventoryItem, m.material_id, with_for_update=True)
        if item:
            item.material_qty += m.quantity_used
    db.delete(task)
    db.commit()
