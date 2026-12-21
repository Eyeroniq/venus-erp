from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app import schemas
from app.database import get_db
from app.models import Company, PurchaseOrder
from app.security import get_current_user, require, require_any

router = APIRouter(prefix="/api/companies", tags=["companies"], dependencies=[Depends(get_current_user)])


def _with_counts(db: Session, companies: list[Company]) -> list[schemas.CompanyOut]:
    ids = [c.company_id for c in companies]
    counts = {
        row.company_id: (row.total, row.open)
        for row in db.execute(
            select(
                PurchaseOrder.company_id,
                func.count().label("total"),
                func.sum(case((PurchaseOrder.status.is_(False), 1), else_=0)).label("open"),
            )
            .where(PurchaseOrder.company_id.in_(ids))
            .group_by(PurchaseOrder.company_id)
        )
    }
    out = []
    for c in companies:
        total, open_ = counts.get(c.company_id, (0, 0))
        out.append(
            schemas.CompanyOut.model_validate(c).model_copy(
                update={"order_count": total, "open_order_count": int(open_ or 0)}
            )
        )
    return out


@router.get("", response_model=list[schemas.CompanyOut], dependencies=[Depends(require_any("orders.view", "orders.write"))])
def list_companies(db: Session = Depends(get_db)):
    return _with_counts(db, list(db.scalars(select(Company).order_by(Company.company_id))))


@router.get("/{company_id}", response_model=schemas.CompanyOut, dependencies=[Depends(require_any("orders.view", "orders.write"))])
def get_company(company_id: str, db: Session = Depends(get_db)):
    c = db.get(Company, company_id)
    if not c:
        raise HTTPException(404, "Company not found")
    return _with_counts(db, [c])[0]


@router.post("", response_model=schemas.CompanyOut, status_code=201, dependencies=[Depends(require("companies.write"))])
def create_company(body: schemas.CompanyCreate, db: Session = Depends(get_db)):
    c = Company(**body.model_dump())
    db.add(c)
    db.commit()
    db.refresh(c)
    return _with_counts(db, [c])[0]


@router.patch("/{company_id}", response_model=schemas.CompanyOut, dependencies=[Depends(require("companies.write"))])
def update_company(company_id: str, body: schemas.CompanyUpdate, db: Session = Depends(get_db)):
    c = db.get(Company, company_id)
    if not c:
        raise HTTPException(404, "Company not found")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(c, k, v)
    db.commit()
    db.refresh(c)
    return _with_counts(db, [c])[0]


@router.delete("/{company_id}", status_code=204, dependencies=[Depends(require("companies.delete"))])
def delete_company(company_id: str, db: Session = Depends(get_db)):
    c = db.get(Company, company_id)
    if not c:
        raise HTTPException(404, "Company not found")
    if db.scalar(select(func.count()).select_from(PurchaseOrder).where(PurchaseOrder.company_id == company_id)):
        raise HTTPException(409, "Company has purchase orders; mark it inactive instead")
    db.delete(c)
    db.commit()
