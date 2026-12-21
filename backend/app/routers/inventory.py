from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import schemas
from app.database import get_db
from app.models import InventoryItem, TaskMaterial
from app.security import get_current_user, require, require_any
from app.serializers import inventory_out

router = APIRouter(prefix="/api/inventory", tags=["inventory"], dependencies=[Depends(get_current_user)])


def _get(db: Session, material_id: str) -> InventoryItem:
    item = db.get(InventoryItem, material_id)
    if not item:
        raise HTTPException(404, "Inventory item not found")
    return item


@router.get("", response_model=list[schemas.InventoryOut], dependencies=[Depends(require_any("inventory.view", "tasks.manage"))])
def list_inventory(category: str | None = None, low_stock: bool = False, db: Session = Depends(get_db)):
    q = select(InventoryItem).order_by(InventoryItem.material_id)
    if category:
        q = q.where(InventoryItem.category == category)
    if low_stock:
        q = q.where(InventoryItem.material_qty <= func.coalesce(InventoryItem.reorder_level, 0))
    return [inventory_out(i) for i in db.scalars(q)]


@router.get("/{material_id}", response_model=schemas.InventoryOut, dependencies=[Depends(require_any("inventory.view", "tasks.manage"))])
def get_item(material_id: str, db: Session = Depends(get_db)):
    return inventory_out(_get(db, material_id))


@router.post("", response_model=schemas.InventoryOut, status_code=201, dependencies=[Depends(require("inventory.write"))])
def create_item(body: schemas.InventoryCreate, db: Session = Depends(get_db)):
    item = InventoryItem(**body.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return inventory_out(item)


@router.patch("/{material_id}", response_model=schemas.InventoryOut, dependencies=[Depends(require("inventory.write"))])
def update_item(material_id: str, body: schemas.InventoryUpdate, db: Session = Depends(get_db)):
    item = _get(db, material_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(item, k, v)
    db.commit()
    db.refresh(item)
    return inventory_out(item)


@router.post("/{material_id}/adjust", response_model=schemas.InventoryOut, dependencies=[Depends(require("inventory.write"))])
def adjust_stock(material_id: str, body: schemas.InventoryAdjust, db: Session = Depends(get_db)):
    item = db.get(InventoryItem, material_id, with_for_update=True)
    if not item:
        raise HTTPException(404, "Inventory item not found")
    new_qty = item.material_qty + Decimal(str(body.delta))
    if new_qty < 0:
        raise HTTPException(409, f"Only {item.material_qty} {item.unit} in stock")
    item.material_qty = new_qty
    db.commit()
    db.refresh(item)
    return inventory_out(item)


@router.delete("/{material_id}", status_code=204, dependencies=[Depends(require("inventory.delete"))])
def delete_item(material_id: str, db: Session = Depends(get_db)):
    item = _get(db, material_id)
    if db.scalar(select(func.count()).select_from(TaskMaterial).where(TaskMaterial.material_id == material_id)):
        raise HTTPException(409, "Item has been issued to tasks and cannot be deleted")
    db.delete(item)
    db.commit()
