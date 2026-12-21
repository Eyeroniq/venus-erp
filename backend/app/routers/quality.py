from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import schemas
from app.database import get_db
from app.models import Drawing, QualityIssue, Task, User
from app.security import get_current_user, require, require_any
from app.serializers import issue_out

router = APIRouter(prefix="/api/quality-issues", tags=["quality"])

LOAD = (selectinload(QualityIssue.drawing), selectinload(QualityIssue.reporter))


def _load(db: Session, issue_id: str) -> QualityIssue:
    q = db.scalar(select(QualityIssue).options(*LOAD).where(QualityIssue.issue_id == issue_id))
    if not q:
        raise HTTPException(404, "Quality issue not found")
    return q


@router.get("", response_model=list[schemas.QualityIssueOut], dependencies=[Depends(require("quality.view"))])
def list_issues(status: str | None = None, db: Session = Depends(get_db)):
    q = select(QualityIssue).options(*LOAD).order_by(QualityIssue.created_at.desc(), QualityIssue.issue_id.desc())
    if status:
        q = q.where(QualityIssue.status == status)
    return [issue_out(i) for i in db.scalars(q)]


@router.post("", response_model=schemas.QualityIssueOut, status_code=201)
def create_issue(body: schemas.QualityIssueCreate, db: Session = Depends(get_db), current: User = Depends(get_current_user)):
    drawing_id = body.drawing_id
    if body.task_id:
        task = db.get(Task, body.task_id)
        if not task:
            raise HTTPException(422, "Unknown task")
        drawing_id = drawing_id or task.drawing_id
    if drawing_id and not db.get(Drawing, drawing_id):
        raise HTTPException(422, "Unknown drawing")
    issue = QualityIssue(**body.model_dump(exclude={"drawing_id"}), drawing_id=drawing_id, reported_by=current.user_id)
    db.add(issue)
    db.commit()
    return issue_out(_load(db, issue.issue_id))


@router.patch("/{issue_id}", response_model=schemas.QualityIssueOut, dependencies=[Depends(require("quality.manage"))])
def update_issue(issue_id: str, body: schemas.QualityIssueUpdate, db: Session = Depends(get_db)):
    issue = _load(db, issue_id)
    data = body.model_dump(exclude_unset=True)
    if "status" in data:
        issue.resolved_at = datetime.now() if data["status"] == "Resolved" else None
    for k, v in data.items():
        setattr(issue, k, v)
    db.commit()
    db.expire_all()
    return issue_out(_load(db, issue_id))


@router.delete("/{issue_id}", status_code=204, dependencies=[Depends(require("quality.delete"))])
def delete_issue(issue_id: str, db: Session = Depends(get_db)):
    issue = _load(db, issue_id)
    db.delete(issue)
    db.commit()
