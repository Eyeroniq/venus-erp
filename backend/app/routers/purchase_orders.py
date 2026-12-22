import re
from datetime import date, datetime

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import schemas, workflow
from app.database import get_db
from app.models import Company, Drawing, DrawingStageHistory, JobCard, PurchaseOrder, TaskGroup, User
from app.po_parser import parse_pdf
from app.security import forbidden, get_current_user, has_permission, operator_processes, require, require_any
from app.serializers import drawing_out, po_detail, po_out

router = APIRouter(prefix="/api", tags=["purchase orders"], dependencies=[Depends(get_current_user)])

PO_LOAD = (
    selectinload(PurchaseOrder.company),
    selectinload(PurchaseOrder.drawings).selectinload(Drawing.tasks),
    selectinload(PurchaseOrder.drawings).selectinload(Drawing.task_types),
    selectinload(PurchaseOrder.drawings).selectinload(Drawing.company),
    selectinload(PurchaseOrder.drawings).selectinload(Drawing.job_card).selectinload(JobCard.operations),
)
DRAWING_LOAD = (
    selectinload(Drawing.job_card).selectinload(JobCard.operations),
    selectinload(Drawing.company),
    selectinload(Drawing.purchase_order),
    selectinload(Drawing.tasks),
    selectinload(Drawing.task_types),
)


def _load_po(db: Session, po_id: str) -> PurchaseOrder:
    po = db.scalar(select(PurchaseOrder).options(*PO_LOAD).where(PurchaseOrder.po_id == po_id))
    if not po:
        raise HTTPException(404, "Purchase order not found")
    return po


def _task_types(db: Session, ids: list[int]) -> list[TaskGroup]:
    if not ids:
        return []
    found = list(db.scalars(select(TaskGroup).where(TaskGroup.task_type_id.in_(ids))))
    if len(found) != len(set(ids)):
        raise HTTPException(422, "Unknown task type id")
    return found


def _set_task_types(drawing: Drawing, types: list[TaskGroup]) -> None:
    drawing.task_types = types
    # keep the reference schema's denormalised text[] column in step with the junction table
    drawing.tasks_required = [t.task_type_name for t in types]


def _sync_drawings_assigned(db: Session, po_id: str) -> None:
    po = db.get(PurchaseOrder, po_id)
    if po:
        po.drawings_assigned = list(
            db.scalars(select(Drawing.drawing_id).where(Drawing.po_id == po_id).order_by(Drawing.drawing_id))
        )


LINE_FIELDS = ("item_no", "part_number", "quantity", "unit", "unit_price", "delivery_date", "hsn_code")


def _new_drawing(db: Session, po: PurchaseOrder, d: schemas.DrawingIn) -> Drawing:
    drawing = Drawing(
        po_id=po.po_id,
        company_id=po.company_id,
        drawing_name=d.drawing_name,
        **{f: getattr(d, f) for f in LINE_FIELDS},
    )
    _set_task_types(drawing, _task_types(db, d.task_type_ids))
    db.add(drawing)
    db.flush()  # drawing ids come from a DB function that reads existing rows
    return drawing


def _duplicate_of(db: Session, company_id: str | None, customer_po_number: str | None, exclude: str | None = None) -> str | None:
    if not customer_po_number:
        return None
    q = select(PurchaseOrder.po_id).where(PurchaseOrder.customer_po_number == customer_po_number.strip())
    if company_id:
        q = q.where(PurchaseOrder.company_id == company_id)
    if exclude:
        q = q.where(PurchaseOrder.po_id != exclude)
    return db.scalar(q)


def _norm(name: str) -> str:
    """Company names compared without case, punctuation or legal suffixes."""
    s = re.sub(r"[^a-z0-9 ]", " ", name.lower())
    s = re.sub(r"\b(private|pvt|limited|ltd|llp|inc|co|company|the)\b", " ", s)
    return " ".join(s.split())


# ---------------- purchase orders ----------------
@router.post("/purchase-orders/parse", response_model=schemas.ParsedPurchaseOrderOut, dependencies=[Depends(require("orders.write"))])
async def parse_purchase_order(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Read a customer's purchase-order PDF into a draft. Nothing is saved."""
    data = await file.read(5 * 1024 * 1024 + 1)
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(413, "The file is larger than 5 MB.")
    if not data.startswith(b"%PDF"):
        raise HTTPException(415, "Only PDF purchase orders can be read.")
    try:
        parsed = parse_pdf(data)
    except Exception:
        raise HTTPException(422, "This PDF could not be read. It may be damaged or password-protected.")

    match = None
    companies = list(db.scalars(select(Company)))
    if parsed.company_gstin:
        match = next((c for c in companies if (c.gstin or "").upper() == parsed.company_gstin.upper()), None)
    if not match and parsed.company_name:
        match = next((c for c in companies if _norm(c.company_name) == _norm(parsed.company_name)), None)

    duplicate = _duplicate_of(db, match.company_id if match else None, parsed.customer_po_number)
    warnings = list(parsed.warnings)
    if duplicate:
        warnings.insert(0, f"PO {parsed.customer_po_number} is already recorded as {duplicate}.")
    return schemas.ParsedPurchaseOrderOut(
        file_name=file.filename or "purchase-order.pdf",
        **parsed.model_dump(exclude={"lines", "warnings", "receiving_date"}),
        lines=[l.model_dump(mode="json") for l in parsed.lines],
        warnings=warnings,
        company_match=schemas.CompanyMatch(company_id=match.company_id, company_name=match.company_name) if match else None,
        duplicate_of=duplicate,
    )


@router.get("/purchase-orders", response_model=list[schemas.PurchaseOrderOut], dependencies=[Depends(require("orders.view"))])
def list_purchase_orders(status: bool | None = None, company_id: str | None = None, db: Session = Depends(get_db)):
    q = select(PurchaseOrder).options(*PO_LOAD).order_by(PurchaseOrder.created_at.desc(), PurchaseOrder.po_id.desc())
    if status is not None:
        q = q.where(PurchaseOrder.status.is_(status))
    if company_id:
        q = q.where(PurchaseOrder.company_id == company_id)
    return [po_out(po) for po in db.scalars(q)]


@router.get("/purchase-orders/{po_id}", response_model=schemas.PurchaseOrderDetail, dependencies=[Depends(require("orders.view"))])
def get_purchase_order(po_id: str, db: Session = Depends(get_db)):
    return po_detail(_load_po(db, po_id))


@router.post("/purchase-orders", response_model=schemas.PurchaseOrderDetail, status_code=201, dependencies=[Depends(require("orders.write"))])
def create_purchase_order(body: schemas.PurchaseOrderCreate, db: Session = Depends(get_db)):
    if not db.get(Company, body.company_id):
        raise HTTPException(422, "Unknown company")
    if dup := _duplicate_of(db, body.company_id, body.customer_po_number):
        raise HTTPException(409, f"PO {body.customer_po_number} from this company is already recorded as {dup}.")
    price = body.price
    if price is None:
        price = round(sum(d.quantity * (d.unit_price or 0) for d in body.drawings), 2)
    po = PurchaseOrder(
        company_id=body.company_id,
        deadline_date=body.deadline_date,
        price=price,
        notes=body.notes,
        customer_po_number=(body.customer_po_number or "").strip() or None,
        po_date=body.po_date,
        payment_terms=body.payment_terms,
        delivery_terms=body.delivery_terms,
        currency=body.currency,
        source_file=body.source_file,
    )
    db.add(po)
    db.flush()  # get the generated PO id
    for d in body.drawings:
        _new_drawing(db, po, d)
    _sync_drawings_assigned(db, po.po_id)
    db.commit()
    return po_detail(_load_po(db, po.po_id))


@router.patch("/purchase-orders/{po_id}", response_model=schemas.PurchaseOrderDetail, dependencies=[Depends(require("orders.write"))])
def update_purchase_order(po_id: str, body: schemas.PurchaseOrderUpdate, db: Session = Depends(get_db)):
    po = db.get(PurchaseOrder, po_id)
    if not po:
        raise HTTPException(404, "Purchase order not found")
    data = body.model_dump(exclude_unset=True)
    if "company_id" in data and not db.get(Company, data["company_id"]):
        raise HTTPException(422, "Unknown company")
    if data.get("customer_po_number") and (
        dup := _duplicate_of(db, data.get("company_id", po.company_id), data["customer_po_number"], exclude=po_id)
    ):
        raise HTTPException(409, f"PO {data['customer_po_number']} from this company is already recorded as {dup}.")
    for k, v in data.items():
        setattr(po, k, v)
    db.commit()
    db.expire_all()
    return po_detail(_load_po(db, po_id))


@router.delete("/purchase-orders/{po_id}", status_code=204, dependencies=[Depends(require("orders.delete"))])
def delete_purchase_order(po_id: str, db: Session = Depends(get_db)):
    po = db.get(PurchaseOrder, po_id)
    if not po:
        raise HTTPException(404, "Purchase order not found")
    db.delete(po)
    db.commit()


# ---------------- drawings ----------------
def _at_my_process(d: Drawing, mine: set[int]) -> bool:
    """An operator sees a job only while its current job-card step is one of their processes."""
    jc = d.__dict__.get("job_card")
    step = workflow.current_step(jc) if jc else None
    return bool(step and step.process_id in mine)


@router.get("/drawings", response_model=list[schemas.DrawingOut], dependencies=[Depends(require_any("process.view", "orders.view", "production.view"))])
def list_drawings(
    po_id: str | None = None,
    dispatch: bool | None = None,
    stage: int | None = None,
    db: Session = Depends(get_db),
    current: User = Depends(get_current_user),
):
    q = select(Drawing).options(*DRAWING_LOAD).order_by(Drawing.drawing_id)
    if stage is not None:
        q = q.where(Drawing.stage == stage)
    if po_id:
        q = q.where(Drawing.po_id == po_id)
    if dispatch is not None:
        q = q.where(Drawing.dispatch.is_(dispatch))
    mine = operator_processes(current)
    return [drawing_out(d) for d in db.scalars(q) if mine is None or _at_my_process(d, mine)]


@router.get("/drawings/{drawing_id}", response_model=schemas.DrawingOut, dependencies=[Depends(require_any("process.view", "orders.view", "production.view"))])
def get_drawing(drawing_id: str, db: Session = Depends(get_db), current: User = Depends(get_current_user)):
    d = db.scalar(select(Drawing).options(*DRAWING_LOAD).where(Drawing.drawing_id == drawing_id))
    mine = operator_processes(current)
    if not d or (mine is not None and not _at_my_process(d, mine)):
        raise HTTPException(404, "Drawing not found")
    return drawing_out(d)


@router.post("/drawings", response_model=schemas.DrawingOut, status_code=201, dependencies=[Depends(require("drawings.write"))])
def create_drawing(body: schemas.DrawingCreate, db: Session = Depends(get_db)):
    po = db.get(PurchaseOrder, body.po_id)
    if not po:
        raise HTTPException(422, "Unknown purchase order")
    drawing = _new_drawing(db, po, body)
    _sync_drawings_assigned(db, po.po_id)
    db.commit()
    return drawing_out(db.scalar(select(Drawing).options(*DRAWING_LOAD).where(Drawing.drawing_id == drawing.drawing_id)))


@router.patch("/drawings/{drawing_id}", response_model=schemas.DrawingOut, dependencies=[Depends(require("drawings.write"))])
def update_drawing(drawing_id: str, body: schemas.DrawingUpdate, db: Session = Depends(get_db)):
    drawing = db.scalar(select(Drawing).options(*DRAWING_LOAD).where(Drawing.drawing_id == drawing_id))
    if not drawing:
        raise HTTPException(404, "Drawing not found")
    data = body.model_dump(exclude_unset=True)
    if "task_type_ids" in data:
        _set_task_types(drawing, _task_types(db, data.pop("task_type_ids") or []))
    for k, v in data.items():
        setattr(drawing, k, v)
    if "dispatch" in data:  # dispatch and stage 8 (Done) are the same thing
        if data["dispatch"] and drawing.stage != 8:
            drawing.stage, drawing.stage_updated_at = 8, datetime.now()
        elif not data["dispatch"] and drawing.stage == 8:
            drawing.stage, drawing.stage_updated_at = 7, datetime.now()
    db.commit()
    db.expire_all()
    return drawing_out(db.scalar(select(Drawing).options(*DRAWING_LOAD).where(Drawing.drawing_id == drawing_id)))


@router.delete("/drawings/{drawing_id}", status_code=204, dependencies=[Depends(require("drawings.write"))])
def delete_drawing(drawing_id: str, db: Session = Depends(get_db)):
    drawing = db.get(Drawing, drawing_id)
    if not drawing:
        raise HTTPException(404, "Drawing not found")
    po_id = drawing.po_id
    db.delete(drawing)
    db.flush()
    _sync_drawings_assigned(db, po_id)
    db.commit()



# ---------------- shop-floor stages ----------------
@router.post("/drawings/{drawing_id}/stage", response_model=schemas.DrawingOut)
def move_stage(drawing_id: str, body: schemas.StageMove, db: Session = Depends(get_db), current: User = Depends(get_current_user)):
    """Record what was done at the current stage and move the job to another stage."""
    drawing = db.scalar(select(Drawing).options(*DRAWING_LOAD).where(Drawing.drawing_id == drawing_id))
    if not drawing:
        raise HTTPException(404, "Drawing not found")
    # Production/Admin move jobs; QA may also clear the quality-check stage
    qa_step = drawing.stage == 7 and has_permission(current, "tasks.inspect")
    if not (has_permission(current, "drawings.write") or qa_step):
        raise forbidden(current, "drawings.write")
    if body.to_stage == drawing.stage:
        raise HTTPException(409, f"The job is already at stage {drawing.stage}.")
    if body.skipped and drawing.stage not in (3, 4, 5, 6):
        raise HTTPException(422, "Only stages 3 to 6 can be skipped.")
    if drawing.stage == 1 and body.to_stage > 1 and not body.details.get("raw_material_checked"):
        raise HTTPException(422, "Check the raw material before the job leaves cutting.")
    if drawing.stage == 7 and body.to_stage == 8 and body.details.get("qc_result") not in ("Pass", "Accepted with deviation"):
        raise HTTPException(422, "Record a passing quality check before dispatch.")

    jc = drawing.job_card
    if body.to_stage > drawing.stage:
        if drawing.stage == 1 and not jc:
            raise HTTPException(422, "Create the job card for this job before it leaves cutting.")
        if jc and not body.skipped:
            open_rows = [o for o in jc.operations if o.required and not o.done and o.stage == drawing.stage]
            if open_rows:
                names = ", ".join(f"{o.sr_no}. {o.process_name}" for o in open_rows[:4])
                raise HTTPException(422, f"Tick the job card rows done for this stage first: {names}.")
    if jc and body.to_stage == 8 and not jc.completion_date:
        jc.completion_date = date.today()

    from_stage = drawing.stage
    details = {**body.details, **({"skipped": True} if body.skipped else {})}
    if body.to_stage > from_stage:  # moving forward records what happened at the stage left
        drawing.stage_details = {**(drawing.stage_details or {}), str(from_stage): {**details, "by": current.full_name or current.username, "at": datetime.now().isoformat(timespec="minutes")}}
    drawing.stage = body.to_stage
    drawing.stage_updated_at = datetime.now()
    drawing.dispatch = body.to_stage == 8
    db.add(DrawingStageHistory(drawing_id=drawing_id, from_stage=from_stage, to_stage=body.to_stage, details=details, note=body.note, user_id=current.user_id))
    _sync_drawings_assigned(db, drawing.po_id)
    db.commit()
    db.expire_all()
    return drawing_out(db.scalar(select(Drawing).options(*DRAWING_LOAD).where(Drawing.drawing_id == drawing_id)))


@router.get("/drawings/{drawing_id}/stage-history", response_model=list[schemas.StageHistoryOut], dependencies=[Depends(require_any("process.view", "orders.view", "production.view"))])
def stage_history(drawing_id: str, db: Session = Depends(get_db)):
    rows = db.scalars(
        select(DrawingStageHistory).options(selectinload(DrawingStageHistory.user))
        .where(DrawingStageHistory.drawing_id == drawing_id).order_by(DrawingStageHistory.created_at, DrawingStageHistory.history_id)
    )
    return [
        schemas.StageHistoryOut(
            history_id=h.history_id, from_stage=h.from_stage, to_stage=h.to_stage,
            from_name=schemas.STAGES[h.from_stage], to_name=schemas.STAGES[h.to_stage],
            details=h.details or {}, note=h.note,
            user_name=(h.user.full_name or h.user.username) if h.user else None, created_at=h.created_at,
        )
        for h in rows
    ]


@router.get("/stages", response_model=dict[int, str])
def list_stages():
    return schemas.STAGES


@router.post("/drawings/{drawing_id}/complete-step", response_model=schemas.DrawingOut)
def complete_step(drawing_id: str, body: schemas.StepComplete, db: Session = Depends(get_db), current: User = Depends(get_current_user)):
    """Record the job's current job-card step and move it on to the next process in its sequence."""
    drawing = db.scalar(select(Drawing).options(*DRAWING_LOAD).where(Drawing.drawing_id == drawing_id))
    if not drawing:
        raise HTTPException(404, "Drawing not found")
    jc = drawing.job_card
    if not jc:
        raise HTTPException(422, "Create the job card for this job first.")
    step = workflow.current_step(jc)
    if not step:
        raise HTTPException(409, "Every process on the job card is done; the job is at quality check.")
    if body.operation_id != step.operation_id:
        raise HTTPException(409, f"The current step is {step.sequence_no or step.sr_no}. {step.process_name} ({step.machine_name}).")
    supervisor = has_permission(current, "drawings.write")
    if not supervisor and step.process_id not in {p.process_id for p in current.processes}:
        raise HTTPException(403, f"You are not assigned to {step.machine_name}: {step.process_name}.")
    if step.stage == 1 and not body.raw_material_checked:
        raise HTTPException(422, "Check the raw material before cutting is signed off.")

    data = body.model_dump(exclude_unset=True, exclude={"operation_id", "raw_material_checked", "surface_treatments", "surface_treatment_other", "note"})
    for k, v in data.items():
        setattr(step, k, v)
    if not step.operator_name:
        step.operator_name = current.full_name or current.username
    if not step.work_date:
        step.work_date = date.today()
    step.done = True
    if body.surface_treatments is not None:
        bad = set(body.surface_treatments) - set(schemas.SURFACE_TREATMENTS)
        if bad:
            raise HTTPException(422, f"Unknown surface treatment: {', '.join(sorted(bad))}")
        jc.surface_treatments = body.surface_treatments
    if body.surface_treatment_other is not None:
        jc.surface_treatment_other = body.surface_treatment_other or None
    if not jc.start_date:
        jc.start_date = date.today()

    from_stage = drawing.stage
    db.flush()
    workflow.sync_stage(drawing, jc)
    nxt = workflow.current_step(jc)
    details = {
        "step": f"{step.sequence_no or step.sr_no}. {step.process_name} ({step.machine_name})",
        **({"observation": step.observation} if step.observation else {}),
        **({"raw_material_checked": True} if body.raw_material_checked else {}),
    }
    drawing.stage_details = {**(drawing.stage_details or {}), str(from_stage): {**details, "by": current.full_name or current.username, "at": datetime.now().isoformat(timespec="minutes")}}
    db.add(DrawingStageHistory(
        drawing_id=drawing_id, from_stage=from_stage, to_stage=drawing.stage,
        details={**details, "next": f"{nxt.process_name} ({nxt.machine_name})" if nxt else "Quality check"},
        note=body.note, user_id=current.user_id,
    ))
    db.commit()
    db.expire_all()
    return drawing_out(db.scalar(select(Drawing).options(*DRAWING_LOAD).where(Drawing.drawing_id == drawing_id)))
