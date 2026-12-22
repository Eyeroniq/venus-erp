"""Job cards (VE/QA/04), the process master list and operator roles."""

from datetime import date

from fastapi.testclient import TestClient

from app.main import app

TINY_PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"


def login(username: str, password: str) -> TestClient:
    c = TestClient(app)
    c.headers["Authorization"] = "Bearer " + c.post("/api/auth/login", data={"username": username, "password": password}).json()["access_token"]
    return c


def test_processes_seeded_and_addable(client):
    procs = client.get("/api/processes").json()
    assert len(procs) >= 27
    assert {"machine_name": "Cutting Mc.", "process_name": "Cutting"}.items() <= procs[0].items()
    new = client.post("/api/processes", json={"machine_name": "Honing Mc.", "process_name": "Honing"})
    assert new.status_code == 201
    assert client.post("/api/processes", json={"machine_name": "honing mc.", "process_name": "HONING"}).status_code == 409
    # in use? no, so it is deleted outright
    assert client.delete(f"/api/processes/{new.json()['process_id']}").status_code == 204


def test_job_card_flow_with_operator_roles_and_drawing(client):
    groups = {g["name"]: g["id"] for g in client.get("/api/user-groups").json()}
    procs = client.get("/api/processes").json()
    cutting = next(p for p in procs if p["process_name"] == "Cutting")
    lathe = next(p for p in procs if p["machine_name"] == "Lathe Mc." and p["process_name"] == "Machining")

    # a worker whose operator role is cutting
    w = client.post("/api/users", json={"username": "jc_rakesh", "password": "secret12", "user_group": groups["Worker"],
                                        "full_name": "Rakesh", "process_ids": [cutting["process_id"]]})
    assert w.status_code == 201, w.text
    assert w.json()["process_ids"] == [cutting["process_id"]]
    assert w.json()["process_names"] == ["Cutting Mc.: Cutting"]

    body = {
        "drawing_number": "8-101-870-035",
        "part_name": "Swivel head",
        "revision": "0.0",
        "customer_name": "Test customer",
        "po_number": "4500001234",
        "quantity": 8,
        "estimated_time": "6 hours",
        "start_date": str(date(2026, 4, 23)),
        "surface_treatments": ["Zinc Plating"],
        "operations": [
            {"process_id": cutting["process_id"], "machine_name": "Cutting Mc.", "process_name": "Cutting", "sequence_no": 1,
             "operator_id": w.json()["user_id"], "required_dimension": "105 x 50 x 20", "observation": "106 x 50 x 20",
             "qty_inspected": 8, "qty_accepted": 8, "remarks": "Checked", "required": True, "done": True},
            {"process_id": lathe["process_id"], "machine_name": "Lathe Mc.", "process_name": "Machining", "sequence_no": 2,
             "required_dimension": "OD 35", "required": True},
            {"machine_name": "Buffing Mc.", "process_name": "Buffing"},  # typed in by hand
        ],
    }
    r = client.post("/api/job-cards", json=body)
    assert r.status_code == 201, r.text
    jc = r.json()
    assert jc["job_card_id"].startswith("JC-") and jc["drawing_number"] == "8-101-870-035"
    assert [o["sr_no"] for o in jc["operations"]] == [1, 2, 3]
    assert jc["operations"][0]["operator_name"] == "Rakesh"  # filled from the user
    # progress counts the rows the job needs: 2 needed, 1 done; stages come from the process list
    assert jc["operation_count"] == 2 and jc["operations_done"] == 1 and jc["status"] == "In progress"
    assert [o["stage"] for o in jc["operations"]] == [1, 2, None]
    assert jc["has_drawing"] is False

    # attach the drawing; anyone can view it
    up = client.put(f"/api/job-cards/{jc['job_card_id']}/drawing", files={"file": ("swivel.pdf", TINY_PDF, "application/pdf")})
    assert up.status_code == 200 and up.json()["has_drawing"] and up.json()["drawing_file_name"] == "swivel.pdf"
    worker = login("jc_rakesh", "secret12")
    got = worker.get(f"/api/job-cards/{jc['job_card_id']}/drawing")
    assert got.status_code == 200 and got.content == TINY_PDF and got.headers["content-type"] == "application/pdf"
    assert worker.get("/api/job-cards").status_code == 200
    # cutting is done and the card now waits at the lathe: off the cutter's list, but they can still open it
    assert not any(c["drawing_number"] == "8-101-870-035" for c in worker.get("/api/job-cards").json())
    assert worker.get(f"/api/job-cards/{jc['job_card_id']}").status_code == 200

    # only admins create or edit
    assert worker.post("/api/job-cards", json=body).status_code == 403
    assert worker.patch(f"/api/job-cards/{jc['job_card_id']}", json={"completion_date": "2026-05-01"}).status_code == 403
    assert worker.put(f"/api/job-cards/{jc['job_card_id']}/drawing", files={"file": ("x.pdf", TINY_PDF, "application/pdf")}).status_code == 403

    # admin completes it and replaces the rows
    done = client.patch(f"/api/job-cards/{jc['job_card_id']}", json={"completion_date": "2026-05-01", "operations": body["operations"][:1]})
    assert done.json()["status"] == "Completed" and done.json()["operation_count"] == 1

    # bad inputs
    assert client.put(f"/api/job-cards/{jc['job_card_id']}/drawing", files={"file": ("x.txt", b"hello", "text/plain")}).status_code == 415
    assert client.post("/api/job-cards", json={**body, "surface_treatments": ["Gold plating"]}).status_code == 422
    assert client.delete(f"/api/job-cards/{jc['job_card_id']}").status_code == 204
