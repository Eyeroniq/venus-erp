"""Model -> response-schema conversion shared by the routers."""

from datetime import date

from app import models, schemas, workflow


def pct(done: int, total: int) -> int:
    return round(done * 100 / total) if total else 0


def _job_card_progress(d: models.Drawing) -> dict:
    jc = d.__dict__.get("job_card")  # only when loaded; never triggers a lazy load
    if not jc:
        return {}
    req = [o for o in jc.operations if o.required]
    steps = [o for o in workflow.route(jc) if not o.done]
    step = lambda o: schemas.StepOut(  # noqa: E731
        operation_id=o.operation_id, process_id=o.process_id, sr_no=o.sr_no, sequence_no=o.sequence_no, machine_name=o.machine_name,
        process_name=o.process_name, stage=o.stage, required_dimension=o.required_dimension,
    )
    return {
        "job_card_id": jc.job_card_id,
        "job_card_required": len(req),
        "job_card_done": sum(1 for o in req if o.done),
        "current_step": step(steps[0]) if steps else None,
        "next_step": step(steps[1]) if len(steps) > 1 else None,
    }


def drawing_out(d: models.Drawing) -> schemas.DrawingOut:
    total = len(d.tasks)
    done = sum(1 for t in d.tasks if t.status)
    return schemas.DrawingOut(
        drawing_id=d.drawing_id,
        po_id=d.po_id,
        company_id=d.company_id,
        company_name=d.company.company_name,
        drawing_name=d.drawing_name,
        dispatch=d.dispatch,
        created_at=d.created_at,
        deadline_date=d.purchase_order.deadline_date,
        task_types=[schemas.TaskGroupOut.model_validate(t) for t in d.task_types],
        task_total=total,
        task_done=done,
        progress=100 if d.dispatch else pct(done, total),
        item_no=d.item_no,
        part_number=d.part_number,
        quantity=float(d.quantity),
        unit=d.unit,
        unit_price=float(d.unit_price) if d.unit_price is not None else None,
        net_value=round(float(d.quantity) * float(d.unit_price), 2) if d.unit_price is not None else None,
        delivery_date=d.delivery_date,
        due_date=d.delivery_date or d.purchase_order.deadline_date,
        hsn_code=d.hsn_code,
        stage=d.stage,
        stage_name=schemas.STAGES.get(d.stage, str(d.stage)),
        stage_details=dict(d.stage_details or {}),
        stage_updated_at=d.stage_updated_at,
        **_job_card_progress(d),
    )


def po_out(po: models.PurchaseOrder) -> schemas.PurchaseOrderOut:
    tasks = [t for d in po.drawings for t in d.tasks]
    done = sum(1 for t in tasks if t.status)
    return schemas.PurchaseOrderOut(
        po_id=po.po_id,
        company_id=po.company_id,
        company_name=po.company.company_name,
        deadline_date=po.deadline_date,
        status=po.status,
        price=float(po.price),
        notes=po.notes,
        created_at=po.created_at,
        updated_at=po.updated_at,
        drawings_assigned=list(po.drawings_assigned or []),
        customer_po_number=po.customer_po_number,
        po_date=po.po_date,
        payment_terms=po.payment_terms,
        delivery_terms=po.delivery_terms,
        currency=po.currency,
        source_file=po.source_file,
        total_quantity=float(sum((d.quantity for d in po.drawings), 0)),
        drawing_count=len(po.drawings),
        dispatched_count=sum(1 for d in po.drawings if d.dispatch),
        task_total=len(tasks),
        task_done=done,
        progress=100 if po.status else pct(done, len(tasks)),
    )


def po_detail(po: models.PurchaseOrder) -> schemas.PurchaseOrderDetail:
    return schemas.PurchaseOrderDetail(
        **po_out(po).model_dump(), drawings=[drawing_out(d) for d in po.drawings]
    )


def user_out(u: models.User, open_tasks: int = 0) -> schemas.UserOut:
    return schemas.UserOut(
        user_id=u.user_id,
        username=u.username,
        full_name=u.full_name,
        email=u.email,
        position=u.position,
        phone_number=u.phone_number,
        is_active=u.is_active,
        user_group=u.user_group,
        group_name=u.group.name,
        created_at=u.created_at,
        last_login=u.last_login,
        open_tasks=open_tasks,
        process_ids=[p.process_id for p in u.processes],
        process_names=[f"{p.machine_name}: {p.process_name}" for p in u.processes],
    )


def stock_status(qty: float, reorder: float) -> str:
    if qty <= 0:
        return "Out of Stock"
    if qty <= reorder:
        return "Low Stock"
    return "In Stock"


def inventory_out(i: models.InventoryItem) -> schemas.InventoryOut:
    qty = float(i.material_qty)
    reorder = float(i.reorder_level or 0)
    price = float(i.unit_price) if i.unit_price is not None else None
    return schemas.InventoryOut(
        material_id=i.material_id,
        material_name=i.material_name,
        material_qty=qty,
        unit_price=price,
        reorder_level=reorder,
        category=i.category,
        unit=i.unit,
        location=i.location,
        created_at=i.created_at,
        updated_at=i.updated_at,
        stock_status=stock_status(qty, reorder),
        stock_value=round(qty * (price or 0), 2),
    )


def task_out(t: models.Task) -> schemas.TaskOut:
    return schemas.TaskOut(
        task_id=t.task_id,
        type_id=t.type_id,
        task_type_name=t.task_type.task_type_name,
        user_id=t.user_id,
        username=t.user.username,
        user_full_name=t.user.full_name,
        po_id=t.po_id,
        drawing_id=t.drawing_id,
        drawing_name=t.drawing.drawing_name,
        company_name=t.purchase_order.company.company_name,
        created_at=t.created_at,
        due_date=t.due_date,
        status=t.status,
        qa_status=t.qa_status,
        details=t.details,
        completed_at=t.completed_at,
        material_amount=float(t.material_amount),
        materials=[
            schemas.TaskMaterialOut(
                material_id=m.material_id,
                material_name=m.material.material_name,
                quantity_used=float(m.quantity_used),
                unit=m.material.unit,
            )
            for m in t.materials
        ],
        is_overdue=(not t.status) and t.due_date < date.today(),
    )


def issue_out(q: models.QualityIssue) -> schemas.QualityIssueOut:
    return schemas.QualityIssueOut(
        issue_id=q.issue_id,
        title=q.title,
        description=q.description,
        task_id=q.task_id,
        drawing_id=q.drawing_id,
        drawing_name=q.drawing.drawing_name if q.drawing else None,
        reported_by=q.reported_by,
        reporter_name=(q.reporter.full_name or q.reporter.username) if q.reporter else None,
        severity=q.severity,
        status=q.status,
        created_at=q.created_at,
        resolved_at=q.resolved_at,
    )
