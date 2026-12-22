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
    # a job card is needed before the job leaves cutting
    no_card = move(2, details={"raw_material_checked": True})
    assert no_card.status_code == 422 and "job card" in no_card.json()["detail"]
    client.post("/api/job-cards", json={"drawing_number": "DWG-STAGE-1", "drawing_id": d["drawing_id"], "quantity": 4})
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


def test_job_card_rows_filled_stage_by_stage(client):
    company = client.post("/api/companies", json={"company_name": "Card Flow Co"}).json()["company_id"]
    soon = str(date.today() + timedelta(days=10))
    d = client.post("/api/purchase-orders", json={"company_id": company, "deadline_date": soon,
                                                  "drawings": [{"drawing_name": "Bush", "part_number": "8-110-606-327", "quantity": 2}]}).json()["drawings"][0]
    procs = client.get("/api/processes").json()
    pick = lambda m, p: next(x for x in procs if x["machine_name"] == m and x["process_name"] == p)
    cutting, lathe = pick("Cutting Mc.", "Cutting"), pick("Lathe Mc.", "Machining")
    rows = [{"process_id": p["process_id"], "machine_name": p["machine_name"], "process_name": p["process_name"],
             "required": p["process_id"] in (cutting["process_id"], lathe["process_id"])} for p in procs]
    jc = client.post("/api/job-cards", json={"drawing_number": "8-110-606-327", "drawing_id": d["drawing_id"], "quantity": 2, "operations": rows}).json()
    assert len(jc["operations"]) == 28 and jc["operation_count"] == 2
    # one card per order line
    assert client.post("/api/job-cards", json={"drawing_number": "x", "drawing_id": d["drawing_id"]}).status_code == 409
    # the line shows its card
    line = next(x for x in client.get("/api/drawings?stage=1").json() if x["drawing_id"] == d["drawing_id"])
    assert line["job_card_id"] == jc["job_card_id"] and (line["job_card_required"], line["job_card_done"]) == (2, 0)

    move = lambda to, **kw: client.post(f"/api/drawings/{d['drawing_id']}/stage", json={"to_stage": to, **kw})
    ok = {"raw_material_checked": True}
    # the cutting row must be ticked done first
    blocked = move(2, details=ok)
    assert blocked.status_code == 422 and "1. Cutting" in blocked.json()["detail"]
    cut_row = next(o for o in jc["operations"] if o["process_id"] == cutting["process_id"])
    filled = client.post(f"/api/job-cards/{jc['job_card_id']}/progress", json={"operations": [
        {"operation_id": cut_row["operation_id"], "operator_name": "Rakesh", "observation": "106 x 50", "qty_inspected": 2, "qty_accepted": 2, "done": True}]})
    assert filled.json()["operations_done"] == 1
    assert move(2, details=ok).status_code == 200
    # machining row still open
    assert move(3).status_code == 422
    lathe_row = next(o for o in jc["operations"] if o["process_id"] == lathe["process_id"])
    client.post(f"/api/job-cards/{jc['job_card_id']}/progress", json={"operations": [{"operation_id": lathe_row["operation_id"], "done": True}]})
    assert move(7).status_code == 200
    client.post(f"/api/job-cards/{jc['job_card_id']}/progress", json={"inspected_by": "Sneha", "approved_by": "Plant head"})
    assert move(8, details={"qc_result": "Pass"}).status_code == 200
    card = client.get(f"/api/job-cards/{jc['job_card_id']}").json()
    assert card["status"] == "Completed" and card["completion_date"] == str(date.today()) and card["inspected_by"] == "Sneha"


def test_worker_fills_only_rows_they_are_qualified_for(client):
    groups = {g["name"]: g["id"] for g in client.get("/api/user-groups").json()}
    procs = client.get("/api/processes").json()
    cutting = next(p for p in procs if p["machine_name"] == "Cutting Mc.")
    lathe = next(p for p in procs if p["machine_name"] == "Lathe Mc." and p["process_name"] == "Machining")
    client.post("/api/users", json={"username": "cutter1", "password": "secret12", "user_group": groups["Worker"], "process_ids": [cutting["process_id"]]})
    w = TestClient(app)
    w.headers["Authorization"] = "Bearer " + w.post("/api/auth/login", data={"username": "cutter1", "password": "secret12"}).json()["access_token"]
    company = client.post("/api/companies", json={"company_name": "Qualified Co"}).json()["company_id"]
    d = client.post("/api/purchase-orders", json={"company_id": company, "deadline_date": str(date.today() + timedelta(days=5)),
                                                  "drawings": [{"drawing_name": "Pin", "part_number": "8-1-1", "quantity": 1}]}).json()["drawings"][0]
    rows = [{"process_id": p["process_id"], "machine_name": p["machine_name"], "process_name": p["process_name"], "required": True} for p in (cutting, lathe)]
    jc = client.post("/api/job-cards", json={"drawing_number": "8-1-1", "drawing_id": d["drawing_id"], "operations": rows}).json()
    cut_op, lathe_op = jc["operations"]
    url = f"/api/job-cards/{jc['job_card_id']}/progress"
    assert w.post(url, json={"operations": [{"operation_id": cut_op["operation_id"], "operator_name": "Cutter", "done": True}]}).status_code == 200
    assert w.post(url, json={"operations": [{"operation_id": lathe_op["operation_id"], "done": True}]}).status_code == 403
    assert w.post(url, json={"approved_by": "me"}).status_code == 403


def test_job_follows_its_job_card_sequence(client):
    procs = client.get("/api/processes").json()
    pick = lambda m, p: next(x for x in procs if x["machine_name"] == m and x["process_name"] == p)
    cutting, vmc, lathe, engrave = pick("Cutting Mc.", "Cutting"), pick("VMC", "Drilling"), pick("Lathe Mc.", "Machining"), pick("Engraving Mc.", "Identification")
    company = client.post("/api/companies", json={"company_name": "Sequence Co"}).json()["company_id"]
    d = client.post("/api/purchase-orders", json={"company_id": company, "deadline_date": str(date.today() + timedelta(days=9)),
                                                  "drawings": [{"drawing_name": "Shaft", "part_number": "8-110-606-327", "quantity": 3}]}).json()["drawings"][0]
    # route: 1 cutting, 2 VMC drilling, 3 lathe machining (back to stage 2), 4 engraving
    seq = {cutting["process_id"]: 1, vmc["process_id"]: 2, lathe["process_id"]: 3, engrave["process_id"]: 4}
    rows = [{"process_id": p["process_id"], "machine_name": p["machine_name"], "process_name": p["process_name"],
             "required": p["process_id"] in seq, "sequence_no": seq.get(p["process_id"])} for p in procs]
    client.post("/api/job-cards", json={"drawing_number": "8-110-606-327", "drawing_id": d["drawing_id"], "quantity": 3, "operations": rows})

    line = lambda: client.get(f"/api/drawings/{d['drawing_id']}").json()
    now = line()
    assert now["stage"] == 1 and now["current_step"]["process_name"] == "Cutting" and now["next_step"]["machine_name"] == "VMC"
    step = lambda **kw: client.post(f"/api/drawings/{d['drawing_id']}/complete-step", json={"operation_id": line()["current_step"]["operation_id"], **kw})

    assert step(observation="ok").status_code == 422  # raw material not checked
    # only the current step can be completed
    other = client.post(f"/api/drawings/{d['drawing_id']}/complete-step", json={"operation_id": now["next_step"]["operation_id"], "raw_material_checked": True})
    assert other.status_code == 409
    r = step(raw_material_checked=True, observation="106 x 50", qty_inspected=3, qty_accepted=3)
    assert r.json()["stage"] == 3 and r.json()["current_step"]["machine_name"] == "VMC"  # sequence 2 is a stage-3 process
    assert step().json()["stage"] == 2  # sequence 3: lathe, back on machining
    assert step().json()["stage"] == 5  # engraving
    done = step(remarks="marked")
    assert done.json()["stage"] == 7 and done.json()["current_step"] is None
    assert (done.json()["job_card_done"], done.json()["job_card_required"]) == (4, 4)
    card = client.get(f"/api/job-cards/{done.json()['job_card_id']}").json()
    cut = next(o for o in card["operations"] if o["process_name"] == "Cutting")
    assert cut["done"] and cut["observation"] == "106 x 50" and cut["operator_name"] and cut["work_date"] == str(date.today())
    assert card["start_date"] == str(date.today())
    left = client.post(f"/api/drawings/{d['drawing_id']}/complete-step", json={"operation_id": cut["operation_id"]})
    assert left.status_code == 409  # nothing left; QC next


def test_operator_sees_and_completes_only_their_process(client):
    groups = {g["name"]: g["id"] for g in client.get("/api/user-groups").json()}
    procs = client.get("/api/processes").json()
    cutting = next(p for p in procs if p["machine_name"] == "Cutting Mc.")
    lathe = next(p for p in procs if p["machine_name"] == "Lathe Mc." and p["process_name"] == "Machining")

    def login(name, pids):
        client.post("/api/users", json={"username": name, "password": "secret12", "user_group": groups["Worker"], "process_ids": pids})
        c = TestClient(app)
        c.headers["Authorization"] = "Bearer " + c.post("/api/auth/login", data={"username": name, "password": "secret12"}).json()["access_token"]
        return c

    cutter, turner = login("only_cutter", [cutting["process_id"]]), login("only_turner", [lathe["process_id"]])
    company = client.post("/api/companies", json={"company_name": "Operator Co"}).json()["company_id"]
    d = client.post("/api/purchase-orders", json={"company_id": company, "deadline_date": str(date.today() + timedelta(days=5)),
                                                  "drawings": [{"drawing_name": "Bush", "part_number": "8-9-9", "quantity": 2}]}).json()["drawings"][0]
    rows = [{"process_id": p["process_id"], "machine_name": p["machine_name"], "process_name": p["process_name"], "required": True, "sequence_no": i + 1}
            for i, p in enumerate((cutting, lathe))]
    jc = client.post("/api/job-cards", json={"drawing_number": "8-9-9", "drawing_id": d["drawing_id"], "operations": rows}).json()
    ids = lambda c: {x["drawing_id"] for x in c.get("/api/drawings").json()}
    cards = lambda c: {x["job_card_id"] for x in c.get("/api/job-cards").json()}

    # at cutting: only the cutter sees it, and the turner can neither see nor complete it
    assert d["drawing_id"] in ids(cutter) and d["drawing_id"] not in ids(turner)
    assert jc["job_card_id"] in cards(cutter) and jc["job_card_id"] not in cards(turner)
    assert turner.get(f"/api/drawings/{d['drawing_id']}").status_code == 404
    step = client.get(f"/api/drawings/{d['drawing_id']}").json()["current_step"]["operation_id"]
    assert turner.post(f"/api/drawings/{d['drawing_id']}/complete-step", json={"operation_id": step, "raw_material_checked": True}).status_code == 403
    r = cutter.post(f"/api/drawings/{d['drawing_id']}/complete-step", json={"operation_id": step, "raw_material_checked": True, "observation": "ok"})
    assert r.status_code == 200

    # now at lathe: it moves to the turner's list and off the cutter's
    assert d["drawing_id"] in ids(turner) and d["drawing_id"] not in ids(cutter)
    assert jc["job_card_id"] not in cards(cutter)
    assert cutter.get(f"/api/job-cards/{jc['job_card_id']}").status_code == 200  # still opens the card they worked on
    # supervisors keep seeing everything
    assert d["drawing_id"] in ids(client)
