"""Aggregate figures for the dashboard and module summary cards."""

from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import Date, case, cast, func, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Company, Drawing, InventoryItem, PurchaseOrder, QualityIssue, Task, TaskGroup, User
from app.security import get_current_user, require, require_any

router = APIRouter(prefix="/api/stats", tags=["stats"], dependencies=[Depends(get_current_user)])


def _f(v) -> float:
    return float(v or 0)


@router.get("/overview", dependencies=[Depends(require("dashboard.view"))])
def overview(db: Session = Depends(get_db)):
    today = date.today()
    month_start = today.replace(day=1)

    total_value, completed_value, month_value, active_orders, overdue_orders = db.execute(
        select(
            func.sum(PurchaseOrder.price),
            func.sum(case((PurchaseOrder.status.is_(True), PurchaseOrder.price), else_=0)),
            func.sum(case((cast(PurchaseOrder.created_at, Date) >= month_start, PurchaseOrder.price), else_=0)),
            func.count().filter(PurchaseOrder.status.is_(False)),
            func.count().filter(PurchaseOrder.status.is_(False), PurchaseOrder.deadline_date < today),
        )
    ).one()

    low_stock_cond = InventoryItem.material_qty <= func.coalesce(InventoryItem.reorder_level, 0)
    inv_count, low_count, stock_value = db.execute(
        select(
            func.count(),
            func.count().filter(low_stock_cond),
            func.sum(InventoryItem.material_qty * func.coalesce(InventoryItem.unit_price, 0)),
        )
    ).one()

    total_emp, active_emp = db.execute(select(func.count(), func.count().filter(User.is_active.is_(True)))).one()

    upcoming = db.execute(
        select(PurchaseOrder.po_id, Company.company_name, PurchaseOrder.deadline_date, PurchaseOrder.price)
        .join(Company)
        .where(PurchaseOrder.status.is_(False), PurchaseOrder.deadline_date <= today + timedelta(days=14))
        .order_by(PurchaseOrder.deadline_date)
        .limit(6)
    ).all()

    recent = db.execute(
        select(PurchaseOrder.po_id, Company.company_name, PurchaseOrder.price, PurchaseOrder.status, PurchaseOrder.created_at)
        .join(Company)
        .order_by(PurchaseOrder.created_at.desc(), PurchaseOrder.po_id.desc())
        .limit(5)
    ).all()

    quality = db.scalars(
        select(QualityIssue)
        .options(selectinload(QualityIssue.drawing))
        .where(QualityIssue.status != "Resolved")
        .order_by(
            case(
                (QualityIssue.severity == "Critical", 0),
                (QualityIssue.severity == "High", 1),
                (QualityIssue.severity == "Medium", 2),
                else_=3,
            ),
            QualityIssue.created_at.desc(),
        )
        .limit(5)
    ).all()

    low_items = db.scalars(select(InventoryItem).where(low_stock_cond).order_by(InventoryItem.material_qty).limit(5)).all()

    start = today - timedelta(days=13)
    completed_by_day = dict(
        db.execute(
            select(cast(Task.completed_at, Date), func.count())
            .where(Task.completed_at.is_not(None), cast(Task.completed_at, Date) >= start)
            .group_by(cast(Task.completed_at, Date))
        ).all()
    )
    created_by_day = dict(
        db.execute(
            select(cast(Task.created_at, Date), func.count())
            .where(cast(Task.created_at, Date) >= start)
            .group_by(cast(Task.created_at, Date))
        ).all()
    )
    trend = []
    for i in range(14):
        d = start + timedelta(days=i)
        trend.append({"date": d.isoformat(), "completed": completed_by_day.get(d, 0), "created": created_by_day.get(d, 0)})

    return {
        "total_order_value": _f(total_value),
        "completed_order_value": _f(completed_value),
        "order_value_this_month": _f(month_value),
        "active_orders": active_orders,
        "overdue_orders": overdue_orders,
        "inventory_items": inv_count,
        "low_stock_count": low_count,
        "stock_value": round(_f(stock_value), 2),
        "total_employees": total_emp,
        "active_employees": active_emp,
        "upcoming_deadlines": [
            {
                "po_id": r.po_id,
                "company_name": r.company_name,
                "deadline_date": r.deadline_date.isoformat(),
                "days_left": (r.deadline_date - today).days,
                "price": _f(r.price),
            }
            for r in upcoming
        ],
        "recent_orders": [
            {
                "po_id": r.po_id,
                "company_name": r.company_name,
                "price": _f(r.price),
                "status": r.status,
                "created_at": r.created_at.isoformat(),
            }
            for r in recent
        ],
        "quality_alerts": [
            {
                "issue_id": q.issue_id,
                "title": q.title,
                "severity": q.severity,
                "status": q.status,
                "drawing_name": q.drawing.drawing_name if q.drawing else None,
            }
            for q in quality
        ],
        "inventory_alerts": [
            {
                "material_id": i.material_id,
                "material_name": i.material_name,
                "material_qty": _f(i.material_qty),
                "reorder_level": _f(i.reorder_level),
                "unit": i.unit,
            }
            for i in low_items
        ],
        "production_trend": trend,
    }


@router.get("/production", dependencies=[Depends(require_any("production.view", "dashboard.view"))])
def production(db: Session = Depends(get_db)):
    today = date.today()
    active_drawings = db.scalar(select(func.count()).select_from(Drawing).where(Drawing.dispatch.is_(False)))
    open_tasks, overdue_tasks, done_today, done_yesterday = db.execute(
        select(
            func.count().filter(Task.status.is_(False)),
            func.count().filter(Task.status.is_(False), Task.due_date < today),
            func.count().filter(cast(Task.completed_at, Date) == today),
            func.count().filter(cast(Task.completed_at, Date) == today - timedelta(days=1)),
        )
    ).one()
    by_type = db.execute(
        select(
            TaskGroup.task_type_name,
            func.count(Task.task_id).filter(Task.status.is_(False)),
            func.count(Task.task_id).filter(Task.status.is_(True)),
        )
        .join(Task, Task.type_id == TaskGroup.task_type_id, isouter=True)
        .group_by(TaskGroup.task_type_id, TaskGroup.task_type_name)
        .order_by(TaskGroup.task_type_id)
    ).all()
    busy = [r for r in by_type if r[1] or r[2]]
    return {
        "active_drawings": active_drawings,
        "open_tasks": open_tasks,
        "overdue_tasks": overdue_tasks,
        "completed_today": done_today,
        "completed_yesterday": done_yesterday,
        "work_centers": len(by_type),
        "busy_work_centers": sum(1 for r in by_type if r[1]),
        "tasks_by_type": [{"task_type_name": n, "open": o, "done": d} for n, o, d in busy],
    }


@router.get("/quality", dependencies=[Depends(require_any("quality.view", "dashboard.view"))])
def quality(db: Session = Depends(get_db)):
    open_, critical, in_progress, resolved = db.execute(
        select(
            func.count().filter(QualityIssue.status == "Open"),
            func.count().filter(QualityIssue.status != "Resolved", QualityIssue.severity == "Critical"),
            func.count().filter(QualityIssue.status == "In Progress"),
            func.count().filter(QualityIssue.status == "Resolved"),
        )
    ).one()
    avg_seconds = db.scalar(
        select(func.avg(func.extract("epoch", QualityIssue.resolved_at - QualityIssue.created_at))).where(
            QualityIssue.resolved_at.is_not(None)
        )
    )
    awaiting, passed = db.execute(
        select(
            func.count().filter(Task.status.is_(True), Task.qa_status.is_(False)),
            func.count().filter(Task.qa_status.is_(True)),
        )
    ).one()
    rejected = db.scalar(select(func.count()).select_from(QualityIssue).where(QualityIssue.task_id.is_not(None)))
    inspected = passed + rejected
    return {
        "open_issues": open_,
        "in_progress_issues": in_progress,
        "critical_open": critical,
        "resolved_issues": resolved,
        "awaiting_inspection": awaiting,
        "qa_passed": passed,
        "qa_rejected": rejected,
        "pass_rate": round(passed * 100 / inspected, 1) if inspected else None,
        "avg_resolution_days": round(float(avg_seconds) / 86400, 1) if avg_seconds else None,
        "generated_at": datetime.now().isoformat(),
    }
