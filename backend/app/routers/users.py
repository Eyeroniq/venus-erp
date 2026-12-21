from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app import schemas
from app.database import get_db
from app.models import Process, Task, User, UserGroup
from app.security import forbidden, get_current_user, has_permission, hash_password, require
from app.serializers import user_out

router = APIRouter(prefix="/api/users", tags=["users"])


def _open_task_counts(db: Session) -> dict[str, int]:
    return dict(
        db.execute(select(Task.user_id, func.count()).where(Task.status.is_(False)).group_by(Task.user_id)).all()
    )


def _processes(db: Session, ids: list[int]) -> list[Process]:
    if not ids:
        return []
    found = list(db.scalars(select(Process).where(Process.process_id.in_(ids))))
    if len(found) != len(set(ids)):
        raise HTTPException(422, "Unknown process")
    return found


def _load(db: Session, user_id: str) -> User:
    u = db.scalar(select(User).options(selectinload(User.group), selectinload(User.processes)).where(User.user_id == user_id))
    if not u:
        raise HTTPException(404, "User not found")
    return u


@router.get("", response_model=list[schemas.UserOut], dependencies=[Depends(require("employees.view"))])
def list_users(active: bool | None = None, db: Session = Depends(get_db)):
    q = select(User).options(selectinload(User.group), selectinload(User.processes)).order_by(User.user_id)
    if active is not None:
        q = q.where(User.is_active.is_(active))
    counts = _open_task_counts(db)
    return [user_out(u, counts.get(u.user_id, 0)) for u in db.scalars(q)]


@router.get("/{user_id}", response_model=schemas.UserOut)
def get_user(user_id: str, db: Session = Depends(get_db), current: User = Depends(get_current_user)):
    if user_id != current.user_id and not has_permission(current, "employees.view"):
        raise forbidden(current, "employees.view")
    return user_out(_load(db, user_id), _open_task_counts(db).get(user_id, 0))


@router.post("", response_model=schemas.UserOut, status_code=201, dependencies=[Depends(require("users.manage"))])
def create_user(body: schemas.UserCreate, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.username == body.username)):
        raise HTTPException(409, "Username already exists")
    if not db.get(UserGroup, body.user_group):
        raise HTTPException(422, "Unknown user group")
    data = body.model_dump(exclude={"password", "process_ids"})
    u = User(**data, password_hash=hash_password(body.password))
    u.processes = _processes(db, body.process_ids)
    db.add(u)
    db.commit()
    return user_out(_load(db, u.user_id))


@router.patch("/{user_id}", response_model=schemas.UserOut)
def update_user(
    user_id: str, body: schemas.UserUpdate, db: Session = Depends(get_db), current: User = Depends(get_current_user)
):
    is_admin = has_permission(current, "users.manage")
    if not is_admin and current.user_id != user_id:
        raise HTTPException(403, "You can only edit your own profile")
    u = _load(db, user_id)
    data = body.model_dump(exclude_unset=True)
    if not is_admin and ({"user_group", "is_active"} & data.keys()):
        raise HTTPException(403, "Only admins can change group or active status")
    if "user_group" in data and not db.get(UserGroup, data["user_group"]):
        raise HTTPException(422, "Unknown user group")
    if "process_ids" in data:
        if not is_admin:
            raise HTTPException(403, "Only admins can change someone's operations")
        u.processes = _processes(db, data.pop("process_ids") or [])
    if (password := data.pop("password", None)) is not None:
        u.password_hash = hash_password(password)
    for k, v in data.items():
        setattr(u, k, v)
    db.commit()
    db.expire_all()
    return user_out(_load(db, user_id), _open_task_counts(db).get(user_id, 0))


@router.delete("/{user_id}", status_code=204)
def delete_user(user_id: str, db: Session = Depends(get_db), current: User = Depends(require("users.manage"))):
    if user_id == current.user_id:
        raise HTTPException(409, "You cannot delete your own account")
    u = _load(db, user_id)
    if db.scalar(select(func.count()).select_from(Task).where(Task.user_id == user_id)):
        raise HTTPException(409, "User has tasks assigned; deactivate the account instead")
    db.delete(u)
    db.commit()
