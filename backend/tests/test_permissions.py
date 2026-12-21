"""Role permissions: each group can do its own job and nothing else."""

from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.security import PERMISSIONS, ROLE_PERMISSIONS

TOMORROW = str(date.today() + timedelta(days=1))


def login(username: str, password: str) -> TestClient:
    c = TestClient(app)
    r = c.post("/api/auth/login", data={"username": username, "password": password})
    assert r.status_code == 200, r.text
    c.headers["Authorization"] = f"Bearer {r.json()['access_token']}"
    return c


@pytest.fixture(scope="module")
def world(client):
    """One account per group, plus an order with a drawing and a task for the worker."""
    groups = {g["name"]: g["id"] for g in client.get("/api/user-groups").json()}
    clients = {"Admin": client}
    users = {}
    for name in ("Production", "QA", "Accounts", "Worker"):
        uname = f"perm_{name.lower()}"
        r = client.post("/api/users", json={"username": uname, "password": "secret12", "user_group": groups[name], "full_name": name})
        assert r.status_code == 201, r.text
        users[name] = r.json()["user_id"]
        clients[name] = login(uname, "secret12")
    # a second worker whose task the first worker must not touch
    r = client.post("/api/users", json={"username": "perm_worker2", "password": "secret12", "user_group": groups["Worker"]})
    users["Worker2"] = r.json()["user_id"]

    company = client.post("/api/companies", json={"company_name": "Perm Test Co"}).json()["company_id"]
    types = {t["task_type_name"]: t["task_type_id"] for t in client.get("/api/task-types").json()}
    po = client.post(
        "/api/purchase-orders",
        json={"company_id": company, "deadline_date": TOMORROW, "price": 1000, "drawings": [{"drawing_name": "Pin", "task_type_ids": [types["Turning"]]}]},
    ).json()
    drawing = po["drawings"][0]["drawing_id"]

    def task_for(user_key):
        r = client.post("/api/tasks", json={"type_id": types["Turning"], "user_id": users[user_key], "drawing_id": drawing, "due_date": TOMORROW})
        assert r.status_code == 201, r.text
        return r.json()["task_id"]

    return {"c": clients, "users": users, "company": company, "po": po["po_id"], "drawing": drawing, "types": types, "task_for": task_for}


def test_me_lists_permissions(world):
    for group, c in world["c"].items():
        perms = set(c.get("/api/auth/me").json()["permissions"])
        assert perms == (set(PERMISSIONS) if group == "Admin" else ROLE_PERMISSIONS[group]), group


def test_worker_is_read_only_except_own_work(world):
    w = world["c"]["Worker"]
    # sees only the process board, job cards and their own work
    assert w.get("/api/drawings").status_code == 200
    assert w.get("/api/job-cards").status_code == 200
    assert w.get("/api/purchase-orders").status_code == 403
    assert w.get("/api/inventory").status_code == 403
    # cannot change orders, companies, drawings, stock, tasks of others, QA
    assert w.post("/api/companies", json={"company_name": "X"}).status_code == 403
    assert w.patch(f"/api/purchase-orders/{world['po']}", json={"price": 1}).status_code == 403
    assert w.delete(f"/api/purchase-orders/{world['po']}").status_code == 403
    assert w.patch(f"/api/drawings/{world['drawing']}", json={"dispatch": True}).status_code == 403
    assert w.post("/api/inventory", json={"material_name": "X"}).status_code == 403
    assert w.post("/api/tasks", json={"type_id": 1, "user_id": world["users"]["Worker"], "drawing_id": world["drawing"], "due_date": TOMORROW}).status_code == 403
    r = w.delete(f"/api/purchase-orders/{world['po']}")
    assert "Your group (Worker) is not allowed to delete purchase orders." == r.json()["detail"]
    # can report an issue but not close it
    issue = w.post("/api/quality-issues", json={"title": "Burr on edge"})
    assert issue.status_code == 201
    assert w.patch(f"/api/quality-issues/{issue.json()['issue_id']}", json={"status": "Resolved"}).status_code == 403


def test_worker_updates_only_own_tasks(world):
    w = world["c"]["Worker"]
    mine = world["task_for"]("Worker")
    theirs = world["task_for"]("Worker2")
    assert w.post(f"/api/tasks/{mine}/status", json={"status": True}).json()["status"] is True
    assert w.post(f"/api/tasks/{theirs}/status", json={"status": True}).status_code == 403
    assert w.post(f"/api/tasks/{mine}/qa", json={"passed": True}).status_code == 403
    # once QA passes it, only a supervisor can reopen it
    assert world["c"]["QA"].post(f"/api/tasks/{mine}/qa", json={"passed": True}).json()["qa_status"] is True
    assert w.post(f"/api/tasks/{mine}/status", json={"status": False}).status_code == 409
    assert world["c"]["Production"].post(f"/api/tasks/{mine}/status", json={"status": False}).json()["status"] is False


def test_qa_inspects_but_does_not_plan(world):
    qa = world["c"]["QA"]
    t = world["task_for"]("Worker")
    world["c"]["Admin"].post(f"/api/tasks/{t}/status", json={"status": True})
    assert qa.post(f"/api/tasks/{t}/qa", json={"passed": False, "notes": "oversize"}).status_code == 200
    issue = [i for i in qa.get("/api/quality-issues").json() if i["task_id"] == t][0]
    assert qa.patch(f"/api/quality-issues/{issue['issue_id']}", json={"status": "Resolved"}).status_code == 200
    assert qa.delete(f"/api/quality-issues/{issue['issue_id']}").status_code == 204
    assert qa.post("/api/tasks", json={"type_id": 1, "user_id": world["users"]["Worker"], "drawing_id": world["drawing"], "due_date": TOMORROW}).status_code == 403
    assert qa.post("/api/inventory", json={"material_name": "X"}).status_code == 403


def test_production_runs_the_floor_but_cannot_delete_records_or_inspect(world):
    p = world["c"]["Production"]
    t = world["task_for"]("Worker")
    assert p.patch(f"/api/tasks/{t}", json={"details": "use fixture B"}).status_code == 200
    assert p.post(f"/api/tasks/{t}/status", json={"status": True}).status_code == 200
    assert p.post(f"/api/tasks/{t}/qa", json={"passed": True}).status_code == 403
    item = p.post("/api/inventory", json={"material_name": "Coolant", "material_qty": 5})
    assert item.status_code == 201
    assert p.post(f"/api/inventory/{item.json()['material_id']}/adjust", json={"delta": 2}).status_code == 200
    assert p.delete(f"/api/inventory/{item.json()['material_id']}").status_code == 403
    assert p.delete(f"/api/purchase-orders/{world['po']}").status_code == 403
    assert p.post("/api/task-types", json={"task_type_name": "Honing"}).status_code == 403


def test_accounts_handles_orders_only(world):
    a = world["c"]["Accounts"]
    r = a.post("/api/purchase-orders", json={"company_id": world["company"], "deadline_date": TOMORROW, "price": 500})
    assert r.status_code == 201
    assert a.patch(f"/api/purchase-orders/{r.json()['po_id']}", json={"price": 750}).json()["price"] == 750
    assert a.post("/api/drawings", json={"po_id": r.json()["po_id"], "drawing_name": "Gear"}).status_code == 403
    assert a.post("/api/inventory", json={"material_name": "X"}).status_code == 403
    assert a.delete(f"/api/purchase-orders/{r.json()['po_id']}").status_code == 403
    assert world["c"]["Admin"].delete(f"/api/purchase-orders/{r.json()['po_id']}").status_code == 204


def test_each_group_sees_only_its_pages(world):
    c = world["c"]
    pages = {
        "/api/stats/overview": {"Admin", "Production", "Accounts"},
        "/api/purchase-orders": {"Admin", "Production", "Accounts"},
        "/api/companies": {"Admin", "Production", "Accounts"},
        "/api/drawings": {"Admin", "Production", "Accounts", "QA", "Worker"},
        "/api/inventory": {"Admin", "Production", "Accounts"},
        "/api/quality-issues": {"Admin", "Production", "QA"},
        "/api/users": {"Admin", "Production"},
        "/api/job-cards": {"Admin", "Production", "Accounts", "QA", "Worker"},
        "/api/stats/quality": {"Admin", "Production", "Accounts", "QA"},
    }
    for path, allowed in pages.items():
        for group, client in c.items():
            code = client.get(path).status_code
            assert (code == 200) == (group in allowed), f"{group} {path} -> {code}"


def test_worker_sees_only_own_tasks(world):
    mine = world["task_for"]("Worker")
    theirs = world["task_for"]("Worker2")
    w = world["c"]["Worker"]
    ids = {t["task_id"] for t in w.get(f"/api/tasks?user_id={world['users']['Worker2']}").json()}
    assert mine in ids and theirs not in ids
    assert w.get(f"/api/tasks/{theirs}").status_code == 403
    assert w.get(f"/api/users/{world['users']['Worker2']}").status_code == 403
    assert w.get(f"/api/users/{world['users']['Worker']}").status_code == 200
