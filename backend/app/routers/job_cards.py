"""Job cards (VE/QA/04) and the process master list that operator roles refer to.

Everyone signed in can view job cards and their drawings; creating and editing them needs
`jobcards.manage` (Admin). Processes can be added from Settings or while filling in a card.
"""

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload, undefer

from app import schemas, workflow
from app.database import get_db
from app.models import Company, Drawing, JobCard, JobCardOperation, Process, PurchaseOrder, User, user_processes
from app.security import forbidden, get_current_user, has_permission, operator_processes, require, require_any

router = APIRouter(prefix="/api", tags=["job cards"], dependencies=[Depends(get_current_user)])

MAX_DRAWING_BYTES = 10 * 1024 * 1024
DRAWING_TYPES = {"application/pdf", "image/png", "image/jpeg", "image/webp"}


# ------------------------------------------------------------------ processes
def _process_out(db: Session, procs: list[Process]) -> list[schemas.ProcessOut]:
    counts = dict(db.execute(select(user_processes.c.process_id, func.count()).group_by(user_processes.c.process_id)).all())
    return [schemas.ProcessOut.model_validate(p).model_copy(update={"operator_count": counts.get(p.process_id, 0)}) for p in procs]


def _require_process_editor(user: User = Depends(get_current_user)) -> User:
    # admins manage the list in Settings; job card editors may add one while filling in a card
    if not (has_permission(user, "settings.manage") or has_permission(user, "jobcards.manage")):
        raise forbidden(user, "settings.manage")
    return user


@router.get("/processes", response_model=list[schemas.ProcessOut])
def list_processes(include_inactive: bool = False, db: Session = Depends(get_db)):
    q = select(Process).order_by(Process.sort_order, Process.process_id)
    if not include_inactive:
        q = q.where(Process.is_active.is_(True))
    return _process_out(db, list(db.scalars(q)))


@router.post("/processes", response_model=schemas.ProcessOut, status_code=201, dependencies=[Depends(_require_process_editor)])
def create_process(body: schemas.ProcessIn, db: Session = Depends(get_db)):
    machine, process = body.machine_name.strip(), body.process_name.strip()
    existing = db.scalar(
        select(Process).where(func.lower(Process.machine_name) == machine.lower(), func.lower(Process.process_name) == process.lower())
    )
    if existing:
        if not existing.is_active:
            existing.is_active = True
            db.commit()
            return _process_out(db, [existing])[0]
        raise HTTPException(409, f"{machine}: {process} is already in the list.")
    last = db.scalar(select(func.max(Process.sort_order))) or 0
    p = Process(machine_name=machine, process_name=process, sort_order=last + 1, stage=body.stage)
    db.add(p)
    db.commit()
    db.refresh(p)
    return _process_out(db, [p])[0]


@router.patch("/processes/{process_id}", response_model=schemas.ProcessOut, dependencies=[Depends(require("settings.manage"))])
def update_process(process_id: int, body: schemas.ProcessUpdate, db: Session = Depends(get_db)):
    p = db.get(Process, process_id)
    if not p:
        raise HTTPException(404, "Process not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(p, k, v.strip() if isinstance(v, str) else v)
    db.commit()
    db.refresh(p)
    return _process_out(db, [p])[0]


@router.delete("/processes/{process_id}", status_code=204, dependencies=[Depends(require("settings.manage"))])
def delete_process(process_id: int, db: Session = Depends(get_db)):
    p = db.get(Process, process_id)
    if not p:
        raise HTTPException(404, "Process not found")
    used = db.scalar(select(func.count()).select_from(JobCardOperation).where(JobCardOperation.process_id == process_id))
    if used:
        # keep history readable: hide it from new cards instead of deleting
        p.is_active = False
    else:
        db.delete(p)
    db.commit()


# ------------------------------------------------------------------ job cards
def _summary(jc: JobCard) -> dict:
    # progress counts the rows this job needs (ticked when the card was made)
    needed = [o for o in jc.operations if o.required]
    done = sum(1 for o in needed if o.done)
    return dict(
        job_card_id=jc.job_card_id,
        drawing_number=jc.drawing_number,
        part_name=jc.part_name,
        customer_name=jc.customer_name or (jc.company.company_name if jc.company else None),
        po_number=jc.po_number,
        po_id=jc.po_id,
        quantity=float(jc.quantity),
        start_date=jc.start_date,
        completion_date=jc.completion_date,
        status="Completed" if jc.completion_date else ("In progress" if done else "Not started"),
        operation_count=len(needed),
        operations_done=done,
        has_drawing=jc.drawing_file_name is not None,
        drawing_file_name=jc.drawing_file_name,
        created_by_name=(jc.creator.full_name or jc.creator.username) if jc.creator else None,
        created_at=jc.created_at,
        updated_at=jc.updated_at,
    )


def _f(v):
    return float(v) if v is not None else None


def _detail(jc: JobCard) -> schemas.JobCardOut:
    ops = [
        schemas.JobCardOperationOut(
            operation_id=o.operation_id,
            sr_no=o.sr_no,
            sequence_no=o.sequence_no,
            process_id=o.process_id,
            machine_name=o.machine_name,
            process_name=o.process_name,
            operator_id=o.operator_id,
            operator_name=o.operator_name,
            work_date=o.work_date,
            required_dimension=o.required_dimension,
            observation=o.observation,
            qty_inspected=_f(o.qty_inspected),
            qty_accepted=_f(o.qty_accepted),
            qty_rework=_f(o.qty_rework),
            qty_rejected=_f(o.qty_rejected),
            remarks=o.remarks,
            stage=o.stage,
            required=o.required,
            done=o.done,
        )
        for o in jc.operations
    ]
    fields = {k: getattr(jc, k) for k in schemas.JobCardFields.model_fields}
    fields["quantity"] = float(jc.quantity)
    fields["surface_treatments"] = list(jc.surface_treatments or [])
    return schemas.JobCardOut(**{**fields, **_summary(jc)}, operations=ops)


LOAD = (selectinload(JobCard.operations), selectinload(JobCard.company), selectinload(JobCard.creator))


def _load(db: Session, job_card_id: str) -> JobCard:
    jc = db.scalar(select(JobCard).options(*LOAD).where(JobCard.job_card_id == job_card_id))
    if not jc:
        raise HTTPException(404, "Job card not found")
    return jc


def _set_operations(db: Session, jc: JobCard, ops: list[schemas.JobCardOperationIn]) -> None:
    operators = {u.user_id: u for u in db.scalars(select(User).where(User.user_id.in_([o.operator_id for o in ops if o.operator_id])))}
    stages = dict(db.execute(select(Process.process_id, Process.stage)).all())
    jc.operations.clear()
    db.flush()
    for i, o in enumerate(ops, start=1):
        if o.operator_id and o.operator_id not in operators:
            raise HTTPException(422, f"Row {i}: unknown operator")
        data = o.model_dump()
        if o.operator_id:
            u = operators[o.operator_id]
            data["operator_name"] = u.full_name or u.username
        if data.get("stage") is None and o.process_id:
            data["stage"] = stages.get(o.process_id)
        if data["done"]:
            data["required"] = True
        jc.operations.append(JobCardOperation(sr_no=i, **data))


def _check_links(db: Session, data: dict) -> None:
    if data.get("company_id") and not db.get(Company, data["company_id"]):
        raise HTTPException(422, "Unknown company")
    if data.get("po_id") and not db.get(PurchaseOrder, data["po_id"]):
        raise HTTPException(422, "Unknown purchase order")
    if data.get("drawing_id") and not db.get(Drawing, data["drawing_id"]):
        raise HTTPException(422, "Unknown drawing")

    unknown = set(data.get("surface_treatments") or []) - set(schemas.SURFACE_TREATMENTS)
    if unknown:
        raise HTTPException(422, f"Unknown surface treatment: {', '.join(sorted(unknown))}")


def _sync_line(db: Session, jc: JobCard) -> None:
    """The order line moves to the Process tab of its card's current step."""
    if jc.drawing_id:
        db.flush()
        drawing = db.get(Drawing, jc.drawing_id)
        db.refresh(jc, ["operations"])
        workflow.sync_stage(drawing, jc)


def _check_one_per_line(db: Session, drawing_id: str | None, exclude: str | None = None) -> None:
    if not drawing_id:
        return
    q = select(JobCard.job_card_id).where(JobCard.drawing_id == drawing_id)
    if exclude:
        q = q.where(JobCard.job_card_id != exclude)
    if other := db.scalar(q):
        raise HTTPException(409, f"This order line already has job card {other}.")


@router.get("/job-cards", response_model=list[schemas.JobCardSummary], dependencies=[Depends(require("jobcards.view"))])
def list_job_cards(db: Session = Depends(get_db), current: User = Depends(get_current_user)):
    q = select(JobCard).options(*LOAD).order_by(JobCard.created_at.desc(), JobCard.job_card_id.desc())
    mine = operator_processes(current)
    return [schemas.JobCardSummary(**_summary(jc)) for jc in db.scalars(q) if mine is None or _waiting_for(jc, mine)]


def _waiting_for(jc: JobCard, mine: set[int]) -> bool:
    """The job is waiting at one of this operator's processes."""
    step = workflow.current_step(jc)
    return bool(step and step.process_id in mine)


def _visible_to(jc: JobCard, current: User) -> bool:
    """Operators open a card while it waits at their process, or once they have a row on it."""
    mine = operator_processes(current)
    return mine is None or any(o.required and o.process_id in mine for o in jc.operations)


@router.get("/job-cards/surface-treatments", response_model=list[str])
def surface_treatments():
    return schemas.SURFACE_TREATMENTS


@router.get("/job-cards/{job_card_id}", response_model=schemas.JobCardOut, dependencies=[Depends(require("jobcards.view"))])
def get_job_card(job_card_id: str, db: Session = Depends(get_db), current: User = Depends(get_current_user)):
    jc = _load(db, job_card_id)
    if not _visible_to(jc, current):
        raise HTTPException(404, "Job card not found")
    return _detail(jc)


@router.post("/job-cards", response_model=schemas.JobCardOut, status_code=201)
def create_job_card(body: schemas.JobCardCreate, db: Session = Depends(get_db), current: User = Depends(require("jobcards.manage"))):
    data = body.model_dump(exclude={"operations"})
    _check_links(db, data)
    _check_one_per_line(db, data.get("drawing_id"))
    data["drawing_number"] = data["drawing_number"].strip()
    jc = JobCard(**data, created_by=current.user_id)
    db.add(jc)
    db.flush()
    _set_operations(db, jc, body.operations)
    _sync_line(db, jc)
    db.commit()
    return _detail(_load(db, jc.job_card_id))


@router.patch("/job-cards/{job_card_id}", response_model=schemas.JobCardOut, dependencies=[Depends(require("jobcards.manage"))])
def update_job_card(job_card_id: str, body: schemas.JobCardUpdate, db: Session = Depends(get_db)):
    jc = _load(db, job_card_id)
    data = body.model_dump(exclude_unset=True, exclude={"operations"})
    _check_links(db, data)
    if "drawing_id" in data:
        _check_one_per_line(db, data["drawing_id"], exclude=job_card_id)
    for k, v in data.items():
        setattr(jc, k, v)
    if body.operations is not None:
        _set_operations(db, jc, body.operations)
    _sync_line(db, jc)
    db.commit()
    db.expire_all()
    return _detail(_load(db, job_card_id))


@router.delete("/job-cards/{job_card_id}", status_code=204, dependencies=[Depends(require("jobcards.manage"))])
def delete_job_card(job_card_id: str, db: Session = Depends(get_db)):
    jc = _load(db, job_card_id)
    db.delete(jc)
    db.commit()


@router.put("/job-cards/{job_card_id}/drawing", response_model=schemas.JobCardOut, dependencies=[Depends(require("jobcards.manage"))])
async def upload_drawing(job_card_id: str, file: UploadFile = File(...), db: Session = Depends(get_db)):
    jc = _load(db, job_card_id)
    data = await file.read(MAX_DRAWING_BYTES + 1)
    if len(data) > MAX_DRAWING_BYTES:
        raise HTTPException(413, "The drawing is larger than 10 MB.")
    kind = "application/pdf" if data.startswith(b"%PDF") else (file.content_type or "")
    if kind not in DRAWING_TYPES:
        raise HTTPException(415, "Upload the drawing as a PDF, PNG, JPG or WebP file.")
    jc.drawing_file = data
    jc.drawing_file_type = kind
    jc.drawing_file_name = file.filename or "drawing.pdf"
    db.commit()
    db.expire_all()
    return _detail(_load(db, job_card_id))


@router.delete("/job-cards/{job_card_id}/drawing", response_model=schemas.JobCardOut, dependencies=[Depends(require("jobcards.manage"))])
def remove_drawing(job_card_id: str, db: Session = Depends(get_db)):
    jc = _load(db, job_card_id)
    jc.drawing_file = jc.drawing_file_type = jc.drawing_file_name = None
    db.commit()
    db.expire_all()
    return _detail(_load(db, job_card_id))


@router.get("/job-cards/{job_card_id}/drawing", dependencies=[Depends(require("jobcards.view"))])
def get_drawing(job_card_id: str, db: Session = Depends(get_db), current: User = Depends(get_current_user)):
    jc = db.scalar(select(JobCard).options(undefer(JobCard.drawing_file), selectinload(JobCard.operations)).where(JobCard.job_card_id == job_card_id))
    if not jc or not _visible_to(jc, current):
        raise HTTPException(404, "Job card not found")
    if not jc.drawing_file:
        raise HTTPException(404, "No drawing attached to this job card")
    name = (jc.drawing_file_name or "drawing").replace('"', "")
    return Response(
        content=jc.drawing_file,
        media_type=jc.drawing_file_type or "application/pdf",
        headers={"Content-Disposition": f'inline; filename="{name}"', "Cache-Control": "private, max-age=300"},
    )


@router.post("/job-cards/{job_card_id}/progress", response_model=schemas.JobCardOut)
def record_progress(job_card_id: str, body: schemas.JobCardProgressIn, db: Session = Depends(get_db), current: User = Depends(get_current_user)):
    """Fill in rows (and the sign-off) as the job goes through a stage on the Process tab."""
    supervisor = any(has_permission(current, p) for p in ("jobcards.manage", "drawings.write", "tasks.inspect"))
    qualified = {p.process_id for p in current.processes}
    if not supervisor and not qualified:
        raise forbidden(current, "drawings.write")
    jc = _load(db, job_card_id)
    by_id = {o.operation_id: o for o in jc.operations}
    header = body.model_dump(exclude_unset=True, exclude={"operations"})
    if header and not supervisor:
        raise HTTPException(403, "Only supervisors and QA sign off the job card.")
    for patch in body.operations:
        op = by_id.get(patch.operation_id)
        if not op:
            raise HTTPException(422, f"Row {patch.operation_id} is not on this job card")
        if not supervisor and op.process_id not in qualified:
            raise HTTPException(403, f"You are not assigned to {op.machine_name}: {op.process_name}. Ask an admin to add it to your operations.")
        for k, v in patch.model_dump(exclude_unset=True, exclude={"operation_id"}).items():
            setattr(op, k, v)
        if op.done:
            op.required = True
    _check_links(db, header)
    for k, v in header.items():
        setattr(jc, k, v)
    db.commit()
    db.expire_all()
    return _detail(_load(db, job_card_id))
