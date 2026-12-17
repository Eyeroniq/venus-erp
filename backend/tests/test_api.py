from datetime import date, timedelta


def test_requires_auth(client):
    from fastapi.testclient import TestClient
    from app.main import app

    assert TestClient(app).get("/api/companies").status_code == 401


def test_bad_login(client):
    r = client.post("/api/auth/login", data={"username": "testadmin", "password": "nope"})
    assert r.status_code == 401


def test_order_to_dispatch_flow(client):
    # company + inventory
    company = client.post("/api/companies", json={"company_name": "Acme Gears", "email": "a@acme.test"}).json()
    assert company["company_id"] == "COM-001"
    steel = client.post(
        "/api/inventory",
        json={"material_name": "EN8 Bar", "material_qty": 100, "reorder_level": 20, "unit": "kg", "unit_price": 90},
    ).json()
    assert steel["material_id"] == "MAT-001" and steel["stock_status"] == "In Stock"

    # PO with two drawings
    types = {t["task_type_name"]: t["task_type_id"] for t in client.get("/api/task-types").json()}
    po = client.post(
        "/api/purchase-orders",
        json={
            "company_id": company["company_id"],
            "deadline_date": str(date.today() + timedelta(days=10)),
            "price": 50000,
            "drawings": [
                {"drawing_name": "Shaft", "task_type_ids": [types["Cutting"], types["Turning"]]},
                {"drawing_name": "Flange", "task_type_ids": [types["Milling"]]},
            ],
        },
    )
    assert po.status_code == 201, po.text
    po = po.json()
    assert po["po_id"] == "PO-001"
    assert po["drawings_assigned"] == ["DRW-001", "DRW-002"]
    assert {t["task_type_name"] for t in po["drawings"][0]["task_types"]} == {"Cutting", "Turning"}

    me = client.get("/api/auth/me").json()

    # task issues material from stock
    task = client.post(
        "/api/tasks",
        json={
            "type_id": types["Cutting"],
            "user_id": me["user_id"],
            "drawing_id": "DRW-001",
            "due_date": str(date.today() + timedelta(days=2)),
            "materials": [{"material_id": "MAT-001", "quantity": 85}],
        },
    )
    assert task.status_code == 201, task.text
    task = task.json()
    assert task["task_id"] == "TASK-0001" and task["material_amount"] == 85
    item = client.get("/api/inventory/MAT-001").json()
    assert item["material_qty"] == 15 and item["stock_status"] == "Low Stock"

    # over-issuing is refused
    r = client.post(
        "/api/tasks",
        json={"type_id": types["Turning"], "user_id": me["user_id"], "drawing_id": "DRW-001",
              "due_date": str(date.today()), "materials": [{"material_id": "MAT-001", "quantity": 50}]},
    )
    assert r.status_code == 409

    # QA can only inspect completed tasks; rejecting logs an issue and reopens the task
    assert client.post(f"/api/tasks/{task['task_id']}/qa", json={"passed": True}).status_code == 409
    assert client.post(f"/api/tasks/{task['task_id']}/status", json={"status": True}).json()["status"] is True
    rejected = client.post(f"/api/tasks/{task['task_id']}/qa", json={"passed": False, "notes": "burr", "severity": "High"}).json()
    assert rejected["status"] is False and rejected["qa_status"] is False
    issues = client.get("/api/quality-issues").json()
    assert len(issues) == 1 and issues[0]["severity"] == "High" and issues[0]["drawing_id"] == "DRW-001"
    resolved = client.patch(f"/api/quality-issues/{issues[0]['issue_id']}", json={"status": "Resolved"}).json()
    assert resolved["resolved_at"] is not None

    client.post(f"/api/tasks/{task['task_id']}/status", json={"status": True})
    passed = client.post(f"/api/tasks/{task['task_id']}/qa", json={"passed": True}).json()
    assert passed["qa_status"] is True

    detail = client.get("/api/purchase-orders/PO-001").json()
    assert detail["task_total"] == 1 and detail["task_done"] == 1 and detail["progress"] == 100

    # dispatch a drawing, then delete the other one
    assert client.patch("/api/drawings/DRW-001", json={"dispatch": True}).json()["dispatch"] is True
    assert client.delete("/api/drawings/DRW-002").status_code == 204
    assert client.get("/api/purchase-orders/PO-001").json()["drawings_assigned"] == ["DRW-001"]

    # material in use cannot be deleted; deleting the task returns stock
    assert client.delete("/api/inventory/MAT-001").status_code == 409
    assert client.delete(f"/api/tasks/{task['task_id']}").status_code == 204
    assert client.get("/api/inventory/MAT-001").json()["material_qty"] == 100

    # company with orders cannot be deleted
    assert client.delete(f"/api/companies/{company['company_id']}").status_code == 409
    assert client.patch("/api/purchase-orders/PO-001", json={"status": True}).json()["status"] is True

    ov = client.get("/api/stats/overview").json()
    assert ov["total_order_value"] == 50000 and ov["completed_order_value"] == 50000


def test_inventory_adjust(client):
    item = client.post("/api/inventory", json={"material_name": "Insert", "material_qty": 5, "category": "tool"}).json()
    assert client.post(f"/api/inventory/{item['material_id']}/adjust", json={"delta": -6}).status_code == 409
    assert client.post(f"/api/inventory/{item['material_id']}/adjust", json={"delta": 10}).json()["material_qty"] == 15


def test_user_admin_rules(client):
    groups = {g["name"]: g["id"] for g in client.get("/api/user-groups").json()}
    r = client.post("/api/users", json={"username": "worker1", "password": "secret1", "user_group": groups["Worker"], "full_name": "W One"})
    assert r.status_code == 201, r.text
    assert client.post("/api/users", json={"username": "worker1", "password": "secret1", "user_group": groups["Worker"]}).status_code == 409

    from fastapi.testclient import TestClient
    from app.main import app

    w = TestClient(app)
    tok = w.post("/api/auth/login", data={"username": "worker1", "password": "secret1"}).json()["access_token"]
    w.headers["Authorization"] = f"Bearer {tok}"
    assert w.post("/api/users", json={"username": "x12", "password": "secret1", "user_group": 1}).status_code == 403
    assert w.patch(f"/api/users/{r.json()['user_id']}", json={"phone_number": "123"}).status_code == 200
    assert w.patch(f"/api/users/{r.json()['user_id']}", json={"user_group": groups["Admin"]}).status_code == 403
    assert w.get("/api/tasks?mine=true").json() == []
