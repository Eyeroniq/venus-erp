import re

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import schemas
from app.database import get_db
from app.models import Company, Drawing, PurchaseOrder, TaskGroup
from app.po_parser import parse_pdf
from app.security import get_current_user, require
from app.serializers import drawing_out, po_detail, po_out

router = APIRouter(prefix="/api", tags=["purchase orders"], dependencies=[Depends(get_current_user)])

PO_LOAD = (
    selectinload(PurchaseOrder.company),
    selectinload(PurchaseOrder.drawings).selectinload(Drawing.tasks),
    selectinload(PurchaseOrder.drawings).selectinload(Drawing.task_types),
    selectinload(PurchaseOrder.drawings).selectinload(Drawing.company),
)
DRAWING_LOAD = (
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


@router.get("/purchase-orders", response_model=list[schemas.PurchaseOrderOut])
def list_purchase_orders(status: bool | None = None, company_id: str | None = None, db: Session = Depends(get_db)):
    q = select(PurchaseOrder).options(*PO_LOAD).order_by(PurchaseOrder.created_at.desc(), PurchaseOrder.po_id.desc())
    if status is not None:
        q = q.where(PurchaseOrder.status.is_(status))
    if company_id:
        q = q.where(PurchaseOrder.company_id == company_id)
    return [po_out(po) for po in db.scalars(q)]


@router.get("/purchase-orders/{po_id}", response_model=schemas.PurchaseOrderDetail)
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
@router.get("/drawings", response_model=list[schemas.DrawingOut])
def list_drawings(po_id: str | None = None, dispatch: bool | None = None, db: Session = Depends(get_db)):
    q = select(Drawing).options(*DRAWING_LOAD).order_by(Drawing.drawing_id)
    if po_id:
        q = q.where(Drawing.po_id == po_id)
    if dispatch is not None:
        q = q.where(Drawing.dispatch.is_(dispatch))
    return [drawing_out(d) for d in db.scalars(q)]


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

