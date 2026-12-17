from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import schemas
from app.database import get_db
from app.models import Task, TaskGroup, UserGroup
from app.security import get_current_user, require

router = APIRouter(prefix="/api", tags=["lookups"], dependencies=[Depends(get_current_user)])


@router.get("/user-groups", response_model=list[schemas.UserGroupOut])
def list_user_groups(db: Session = Depends(get_db)):
    return db.scalars(select(UserGroup).order_by(UserGroup.id)).all()


@router.get("/task-types", response_model=list[schemas.TaskGroupOut])
def list_task_types(db: Session = Depends(get_db)):
    return db.scalars(select(TaskGroup).order_by(TaskGroup.task_type_id)).all()


@router.post("/task-types", response_model=schemas.TaskGroupOut, status_code=201, dependencies=[Depends(require("settings.manage"))])
def create_task_type(body: schemas.TaskGroupCreate, db: Session = Depends(get_db)):
    tg = TaskGroup(**body.model_dump())
    db.add(tg)
    db.commit()
    db.refresh(tg)
    return tg


@router.delete("/task-types/{task_type_id}", status_code=204, dependencies=[Depends(require("settings.manage"))])
def delete_task_type(task_type_id: int, db: Session = Depends(get_db)):
    tg = db.get(TaskGroup, task_type_id)
    if not tg:
        raise HTTPException(404, "Task type not found")
    if db.scalar(select(func.count()).select_from(Task).where(Task.type_id == task_type_id)):
        raise HTTPException(409, "Task type is used by existing tasks")
    db.delete(tg)
    db.commit()
