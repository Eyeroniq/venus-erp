"""Create the first admin account and (optionally) demo data.

    python -m app.seed           # admin user only
    python -m app.seed --demo    # admin user + sample companies, orders, inventory, tasks

Safe to re-run: the admin is created only if missing, demo data only if the DB has no companies.
"""

import argparse
import random
from datetime import date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import SessionLocal
from app.models import (
    Company,
    Drawing,
    InventoryItem,
    PurchaseOrder,
    QualityIssue,
    Task,
    TaskGroup,
    TaskMaterial,
    User,
    UserGroup,
)
from app.security import hash_password


def group_id(db: Session, name: str) -> int:
    return db.scalar(select(UserGroup.id).where(UserGroup.name == name))


def ensure_admin(db: Session) -> User:
    s = get_settings()
    admin = db.scalar(select(User).where(User.username == s.seed_admin_username))
    if admin:
        print(f"Admin '{admin.username}' already exists")
        return admin
    admin = User(
        username=s.seed_admin_username,
        password_hash=hash_password(s.seed_admin_password),
        user_group=group_id(db, "Admin"),
        full_name="Plant Administrator",
        email="admin@venusengg.local",
        position="ERP Administrator",
    )
    db.add(admin)
    db.commit()
    print(f"Created admin user '{admin.username}' (password from SEED_ADMIN_PASSWORD)")
    return admin


def seed_demo(db: Session, admin: User) -> None:
    if db.scalar(select(func.count()).select_from(Company)):
        print("Demo data skipped: database already has companies")
        return
    rng = random.Random(42)
    today = date.today()

    companies = [
        Company(company_name="Tata Motors Ltd.", contact_person="Rakesh Sharma", email="purchase@tatamotors.example", phone="+91 20 6613 3000"),
        Company(company_name="Kirloskar Pneumatic", contact_person="Anita Kulkarni", email="vendors@kirloskar.example", phone="+91 20 2672 7000"),
        Company(company_name="Bharat Forge", contact_person="Suresh Patil", email="supply@bharatforge.example", phone="+91 20 6704 2777"),
        Company(company_name="Thermax Ltd.", contact_person="Meera Joshi", email="sourcing@thermax.example", phone="+91 20 6612 2100"),
        Company(company_name="Cummins India", contact_person="Vikram Rao", email="po@cummins.example", phone="+91 20 6706 7000", is_active=False),
    ]
    for c in companies:
        db.add(c)
        db.flush()

    inventory = [
        ("EN8 Steel Round Bar 40mm", "raw", "kg", 850, 92.5, 200, "Raw Material Store"),
        ("MS Plate 10mm", "raw", "kg", 120, 68, 150, "Raw Material Store"),
        ("SS304 Sheet 2mm", "raw", "sheet", 40, 4250, 15, "Raw Material Store"),
        ("Aluminium 6061 Block", "raw", "kg", 0, 310, 50, "Raw Material Store"),
        ("Brass Hex Rod 25mm", "raw", "kg", 65, 540, 40, "Raw Material Store"),
        ("Carbide Insert CNMG 120408", "tool", "pcs", 18, 420, 25, "Tool Crib"),
        ("HSS Drill 8.5mm", "tool", "pcs", 34, 165, 10, "Tool Crib"),
        ("M10 Tap Set", "tool", "set", 6, 980, 4, "Tool Crib"),
        ("Machined Flange (semi-finished)", "wip", "pcs", 45, 1250, 0, "Shop Floor - Bay 2"),
        ("Pump Housing Casting", "wip", "pcs", 22, 3400, 0, "Shop Floor - Bay 1"),
        ("Hydraulic Coupling Assy", "finished", "pcs", 120, 2850, 30, "Finished Goods Store"),
        ("Gear Shaft 32T", "finished", "pcs", 60, 1980, 20, "Finished Goods Store"),
        ("VCI Wrap Roll", "packaging", "roll", 8, 650, 5, "Dispatch Area"),
        ("Wooden Crate (Medium)", "packaging", "pcs", 3, 1100, 6, "Dispatch Area"),
    ]
    items = []
    for name, cat, unit, qty, price, reorder, loc in inventory:
        it = InventoryItem(
            material_name=name, category=cat, unit=unit, material_qty=qty, unit_price=price, reorder_level=reorder, location=loc
        )
        db.add(it)
        db.flush()
        items.append(it)

    people = [
        ("rahul.p", "Production", "Rahul Pawar", "Production Supervisor"),
        ("sneha.k", "QA", "Sneha Kadam", "Quality Inspector"),
        ("amit.d", "Worker", "Amit Deshmukh", "CNC Operator"),
        ("vijay.s", "Worker", "Vijay Shinde", "VMC Operator"),
        ("pooja.m", "Worker", "Pooja More", "Grinding Operator"),
        ("kiran.j", "Worker", "Kiran Jadhav", "Welder"),
        ("neha.g", "Accounts", "Neha Gokhale", "Accounts Executive"),
    ]
    users = {}
    for username, grp, name, pos in people:
        u = User(
            username=username,
            password_hash=hash_password(get_settings().seed_demo_password),
            user_group=group_id(db, grp),
            full_name=name,
            position=pos,
            email=f"{username}@venusengg.local",
            phone_number=f"+91 98{rng.randint(10000000, 99999999)}",
        )
        db.add(u)
        db.flush()
        users[username] = u
    workers = [users[k] for k in ("amit.d", "vijay.s", "pooja.m", "kiran.j")]

    types = {t.task_type_name: t for t in db.scalars(select(TaskGroup))}
    orders = [
        (0, 18, 245000, ["Gear Shaft 32T", "Bearing Housing"], ["Cutting", "Turning", "CNC", "Cylindrical Grinding"], -20, True),
        (1, 9, 128500, ["Valve Body", "Valve Spindle"], ["Cutting", "VMC", "Drilling", "Tapping"], -12, False),
        (2, 4, 312000, ["Crank Bracket", "Mounting Plate", "Spacer Ring"], ["Cutting", "Milling", "Drilling", "Surface Grinding"], -8, False),
        (3, 2, 87500, ["Heat Exchanger Flange"], ["Cutting", "Turning", "Welding", "Surface Treatment"], -6, False),
        (0, 25, 198000, ["Steering Knuckle Fixture"], ["Design", "VMC", "Surface Grinding", "Quality Control"], -3, False),
        (1, -2, 64000, ["Piston Rod"], ["Turning", "Cylindrical Grinding", "Surface Treatment"], -15, False),
    ]
    for comp_idx, deadline_in, price, drawing_names, type_names, created_ago, done in orders:
        created = datetime.now() - timedelta(days=-created_ago if created_ago < 0 else created_ago)
        po = PurchaseOrder(
            company_id=companies[comp_idx].company_id,
            deadline_date=today + timedelta(days=deadline_in),
            price=price,
            status=done,
            created_at=created,
            updated_at=created,
        )
        db.add(po)
        db.flush()
        for dn in drawing_names:
            tg = [types[n] for n in type_names]
            d = Drawing(
                po_id=po.po_id,
                company_id=po.company_id,
                drawing_name=dn,
                task_types=tg,
                tasks_required=[t.task_type_name for t in tg],
                dispatch=done,
                created_at=created,
            )
            db.add(d)
            db.flush()
            # one task per required operation, progressing in order
            n_done = len(tg) if done else rng.randint(0, len(tg) - 1)
            for i, t in enumerate(tg):
                is_done = i < n_done
                worker = rng.choice(workers)
                due = created.date() + timedelta(days=2 + i * 2)
                completed_at = datetime.combine(min(due, today), datetime.min.time()) + timedelta(hours=10 + i) if is_done else None
                task = Task(
                    type_id=t.task_type_id,
                    user_id=worker.user_id,
                    po_id=po.po_id,
                    drawing_id=d.drawing_id,
                    due_date=due if is_done or due >= today - timedelta(days=3) else today + timedelta(days=i),
                    status=is_done,
                    qa_status=is_done and (done or rng.random() < 0.6),
                    details=f"{t.task_type_name} for {dn} as per drawing {d.drawing_id}",
                    created_at=created + timedelta(hours=i),
                    completed_at=completed_at,
                )
                db.add(task)
                db.flush()
                if t.task_type_name == "Cutting":
                    raw = rng.choice([it for it in items if it.category == "raw" and it.material_qty > 20])
                    qty = Decimal(rng.randint(5, 20))
                    raw.material_qty -= qty
                    db.add(TaskMaterial(task_id=task.task_id, material_id=raw.material_id, quantity_used=qty))
                    task.materials_assigned = [raw.material_id]
                    task.material_amount = qty
        db.flush()
        po.drawings_assigned = list(db.scalars(select(Drawing.drawing_id).where(Drawing.po_id == po.po_id)))

    # a few tasks finishing today so the dashboards have current activity
    for t in db.scalars(select(Task).where(Task.status.is_(False)).limit(3)):
        t.status = True
        t.completed_at = datetime.now() - timedelta(hours=1)

    drawings = list(db.scalars(select(Drawing)))
    issues = [
        ("Surface finish out of spec (Ra 3.2 vs 1.6)", "High", "Open", 2),
        ("Bore diameter oversize by 0.04 mm", "Critical", "In Progress", 4),
        ("Thread pitch mismatch on M10 tapping", "Medium", "Resolved", 9),
        ("Weld porosity found during visual inspection", "High", "Open", 1),
        ("Burr on chamfer edges", "Low", "Resolved", 12),
    ]
    for title, sev, status, ago in issues:
        created = datetime.now() - timedelta(days=ago)
        db.add(
            QualityIssue(
                title=title,
                severity=sev,
                status=status,
                drawing_id=rng.choice(drawings).drawing_id,
                reported_by=users["sneha.k"].user_id,
                created_at=created,
                resolved_at=created + timedelta(days=rng.randint(1, 3)) if status == "Resolved" else None,
            )
        )
    db.commit()
    print("Demo data created (demo staff accounts use SEED_DEMO_PASSWORD)")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--demo", action="store_true", help="also load sample data")
    args = parser.parse_args()
    with SessionLocal() as db:
        admin = ensure_admin(db)
        if args.demo:
            seed_demo(db, admin)


if __name__ == "__main__":
    main()
