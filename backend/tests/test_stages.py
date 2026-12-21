"""Shop-floor stages 1-8 for order lines."""

from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.main import app


def test_new_lines_flow_through_stages(client):
    company = client.post("/api/companies", json={"company_name": "Stage Co"}).json()["company_id"]
    soon = str(date.today() + timedelta(days=10))
    po = client.post("/api/purchase-orders", json={"company_id": company, "deadline_date": soon,
                                                   "drawings": [{"drawing_name": "Shaft", "quantity": 4, "unit_price": 100}]}).json()
    d = po["drawings"][0]
    assert d["stage"] == 1 and d["stage_name"] == "Cutting"
    assert any(x["drawing_id"] == d["drawing_id"] for x in client.get("/api/drawings?stage=1").json())

    move = lambda to, **kw: client.post(f"/api/drawings/{d['drawing_id']}/stage", json={"to_stage": to, **kw})
    # cutting needs the raw-material check
    assert move(2).status_code == 422
    r = move(2, details={"raw_material_checked": True, "material": "EN8 40 mm"})
    assert r.json()["stage"] == 2 and r.json()["stage_details"]["1"]["material"] == "EN8 40 mm"
    assert move(3, details={"send_to": "VMC"}).json()["stage"] == 3
    assert move(4, details={"machines": ["VMC", "Drilling"]}).json()["stage"] == 4
    assert move(5, details={"grinding": "Both"}).json()["stage"] == 5
    r = move(6, skipped=True)  # no engraving
    assert r.json()["stage_details"]["5"]["skipped"] is True
    assert move(7, details={"treatment": "Zinc Plating"}).json()["stage"] == 7
    # dispatch needs a passing QC
    assert move(8, details={"qc_result": "Rework"}).status_code == 422
    done = move(8, details={"qc_result": "Pass", "qty_accepted": 4})
    assert done.json()["stage"] == 8 and done.json()["dispatch"] is True
    hist = client.get(f"/api/drawings/{d['drawing_id']}/stage-history").json()
    assert [h["to_stage"] for h in hist] == [2, 3, 4, 5, 6, 7, 8]
    # undoing dispatch puts it back in QC
    back = client.patch(f"/api/drawings/{d['drawing_id']}", json={"dispatch": False}).json()
    assert back["stage"] == 7 and back["dispatch"] is False


def test_workers_cannot_move_jobs(client):
    groups = {g["name"]: g["id"] for g in client.get("/api/user-groups").json()}
    client.post("/api/users", json={"username": "stage_worker", "password": "secret12", "user_group": groups["Worker"]})
    w = TestClient(app)
    w.headers["Authorization"] = "Bearer " + w.post("/api/auth/login", data={"username": "stage_worker", "password": "secret12"}).json()["access_token"]
    d = client.get("/api/drawings?stage=1").json()[0]
    assert w.post(f"/api/drawings/{d['drawing_id']}/stage", json={"to_stage": 2, "details": {"raw_material_checked": True}}).status_code == 403
    assert w.get("/api/drawings?stage=1").status_code == 200
