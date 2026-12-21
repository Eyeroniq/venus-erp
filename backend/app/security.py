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
        "companies.write",
        "orders.write",
        "drawings.write",
        "tasks.manage",
        "tasks.update_any",
        "inventory.write",
        "quality.manage",
    },
    "QA": {"tasks.inspect", "quality.manage", "quality.delete"},
    "Accounts": {"companies.write", "orders.write"},
    "Worker": set(),
}


def permissions_for(user: User) -> set[str]:
    return ROLE_PERMISSIONS.get(user.group.name, set())


def has_permission(user: User, permission: str) -> bool:
    return permission in permissions_for(user)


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


require_admin = require("users.manage")
