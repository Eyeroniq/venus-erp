from datetime import datetime, timedelta, timezone

import bcrypt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import User

ALGORITHM = "HS256"
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), password_hash.encode())
    except ValueError:
        return False


def create_access_token(subject: str) -> str:
    settings = get_settings()
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    return jwt.encode({"sub": subject, "exp": expire}, settings.secret_key, algorithm=ALGORITHM)


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, get_settings().secret_key, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
    except JWTError:
        raise unauthorized
    if not user_id:
        raise unauthorized
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise unauthorized
    return user


# ---------------------------------------------------------------- permissions
# Every signed-in user can read everything, report quality issues, edit their own profile
# and mark their own tasks done. Anything else needs one of these permissions.
PERMISSIONS: dict[str, str] = {
    # what each group may see
    "dashboard.view": "view the dashboard and business figures",
    "orders.view": "view purchase orders and companies",
    "process.view": "view the process stages",
    "production.view": "view production planning and everyone's tasks",
    "quality.view": "view quality issues",
    "inventory.view": "view inventory",
    "employees.view": "view employees",
    "jobcards.view": "view job cards",
    # what each group may change
    "companies.write": "add or edit companies",
    "companies.delete": "delete companies",
    "orders.write": "create or edit purchase orders",
    "orders.delete": "delete purchase orders",
    "drawings.write": "add, edit, dispatch or delete drawings",
    "tasks.manage": "assign, edit or delete tasks",
    "tasks.update_any": "change the status of other people's tasks",
    "tasks.inspect": "pass or reject tasks in QA",
    "inventory.write": "add, edit or adjust inventory",
    "inventory.delete": "delete inventory items",
    "quality.manage": "change quality issues",
    "quality.delete": "delete quality issues",
    "users.manage": "manage employees",
    "jobcards.manage": "create or edit job cards",
    "settings.manage": "change settings",
}

ROLE_PERMISSIONS: dict[str, set[str]] = {
    "Admin": set(PERMISSIONS),
    "Production": {
        "dashboard.view",
        "orders.view",
        "process.view",
        "production.view",
        "quality.view",
        "inventory.view",
        "employees.view",
        "jobcards.view",
        "companies.write",
        "orders.write",
        "drawings.write",
        "tasks.manage",
        "tasks.update_any",
        "inventory.write",
        "quality.manage",
    },
    "QA": {"process.view", "production.view", "quality.view", "jobcards.view", "tasks.inspect", "quality.manage", "quality.delete"},
    "Accounts": {"dashboard.view", "orders.view", "inventory.view", "jobcards.view", "companies.write", "orders.write"},
    # workers see the process board, job cards and their own tasks; they fill in rows for
    # the processes they are qualified to run (their operator roles)
    "Worker": {"process.view", "jobcards.view"},
}


def permissions_for(user: User) -> set[str]:
    return ROLE_PERMISSIONS.get(user.group.name, set())


def has_permission(user: User, permission: str) -> bool:
    return permission in permissions_for(user)


# rights that let someone see the whole shop floor, not only their own processes
OVERSIGHT = ("drawings.write", "tasks.inspect", "orders.view", "production.view", "jobcards.manage")


def operator_processes(user: User) -> set[int] | None:
    """For a shop-floor operator, the process ids in their operator roles; None for anyone who oversees all jobs."""
    if any(has_permission(user, p) for p in OVERSIGHT):
        return None
    return {p.process_id for p in user.processes}


def forbidden(user: User, permission: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=f"Your group ({user.group.name}) is not allowed to {PERMISSIONS[permission]}.",
    )


def require(permission: str):
    """Route dependency: the signed-in user must hold `permission`."""
    if permission not in PERMISSIONS:
        raise ValueError(f"Unknown permission {permission}")

    def dependency(user: User = Depends(get_current_user)) -> User:
        if not has_permission(user, permission):
            raise forbidden(user, permission)
        return user

    return dependency


def require_any(*permissions: str):
    """Route dependency: the signed-in user must hold at least one of `permissions`."""
    for p in permissions:
        if p not in PERMISSIONS:
            raise ValueError(f"Unknown permission {p}")

    def dependency(user: User = Depends(get_current_user)) -> User:
        if not any(has_permission(user, p) for p in permissions):
            raise forbidden(user, permissions[0])
        return user

    return dependency


require_admin = require("users.manage")
