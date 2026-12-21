"""Purchase-order PDF import: parser rules and the order API's line items.

The fixture is a made-up order laid out like an SAP purchase order as pypdf extracts it
(values sometimes before their labels). Real customer PDFs are not committed.
"""

from datetime import date, timedelta

from app.po_parser import parse_text

SAMPLE = """Acme Industries Private Limited.
Acme Industries Private Limited is committed to high standards of business ethics.
Acme Industries Private Limited
4509990001PO Number:
I00Purchasing Group:
02.03.2026Date:
55500011Vendor:
JANE ROEContact person:
020-5550100Telephone:
+91 2055550199Fax number:
jane.roe@acme.example.comE-Mail:
21.04.2026Receiving Date:
27ABCDE1234F1Z5Your GSTIN with us is:
29AACCA1234B1ZXOur GSTIN number is:
Delivery Condition:FCA pune according to incoterms 2020
30 days netTerms of Payment:
4509990001PO Number: 02.03.2026/
00010 7-100-200-301 SHAFT KEYED 3 PC 1,200.00 3,600.00
RO IN: Inter State GST(IGST)
3 Piece 10.04.2026
00020 7-100-200-302 Bush bronze 10 PC  45.50   455.00
84229090HSN code:
00030 7-100-200-303 Plate 2 NOS 1,000.00 2,000.00
INRTotal net item value 6,055.00
"""


def test_parser_reads_header_lines_and_dates():
    po = parse_text(SAMPLE)
    assert po.customer_po_number == "4509990001"
    assert po.po_date == date(2026, 3, 2)
    assert po.company_name == "Acme Industries Private Limited"
    assert po.company_gstin == "29AACCA1234B1ZX"
    assert po.contact_person == "JANE ROE"
    assert po.contact_email == "jane.roe@acme.example.com"
    assert po.contact_phone == "020-5550100"  # not the fax number on the next line
    assert po.payment_terms == "30 days net"
    assert po.delivery_terms == "FCA pune according to incoterms 2020"
    assert po.total == 6055.0
    assert [l.item_no for l in po.lines] == ["00010", "00020", "00030"]
    first, second, third = po.lines
    assert (first.part_number, first.description, first.quantity, first.unit) == ("7-100-200-301", "SHAFT KEYED", 3, "PC")
    assert (first.unit_price, first.net_value, first.delivery_date) == (1200.0, 3600.0, date(2026, 4, 10))
    assert (second.quantity, second.unit_price, second.hsn_code) == (10, 45.5, "84229090")
    # items without their own schedule are due on the receiving date
    assert second.delivery_date == third.delivery_date == date(2026, 4, 21)
    assert third.unit == "NOS"
    assert po.deadline_date == date(2026, 4, 21)
    assert po.warnings == []


def test_parser_flags_mismatched_totals_and_missing_lines():
    po = parse_text(SAMPLE.replace("6,055.00", "9,999.00"))
    assert any("add up to 6,055.00" in w for w in po.warnings)
    empty = parse_text("Some Company Ltd\nNothing useful here at all, just a letter about a meeting.\n")
    assert any("No line items" in w for w in empty.warnings)


def test_parse_endpoint_rejects_non_pdf(client):
    r = client.post("/api/purchase-orders/parse", files={"file": ("po.txt", b"hello", "text/plain")})
    assert r.status_code == 415


def test_order_with_line_items_and_duplicate_guard(client):
    company = client.post("/api/companies", json={"company_name": "Line Item Co", "gstin": "29AACCA1234B1ZX"}).json()
    types = {t["task_type_name"]: t["task_type_id"] for t in client.get("/api/task-types").json()}
    soon = str(date.today() + timedelta(days=20))
    body = {
        "company_id": company["company_id"],
        "customer_po_number": "4509990001",
        "po_date": str(date.today()),
        "deadline_date": soon,
        "payment_terms": "30 days net",
        "drawings": [
            {"drawing_name": "SHAFT KEYED", "item_no": "00010", "part_number": "7-100-200-301", "quantity": 3,
             "unit": "PC", "unit_price": 1200, "delivery_date": soon, "task_type_ids": [types["Turning"]]},
            {"drawing_name": "Bush bronze", "item_no": "00020", "quantity": 10, "unit_price": 45.5},
        ],
    }
    r = client.post("/api/purchase-orders", json=body)
    assert r.status_code == 201, r.text
    po = r.json()
    # price defaults to the sum of the lines
    assert po["price"] == 4055.0 and po["total_quantity"] == 13
    assert po["customer_po_number"] == "4509990001" and po["payment_terms"] == "30 days net"
    shaft = po["drawings"][0]
    assert (shaft["quantity"], shaft["unit_price"], shaft["net_value"], shaft["part_number"]) == (3, 1200, 3600, "7-100-200-301")
    assert po["drawings"][1]["due_date"] == soon  # falls back to the order deadline

    # the same customer PO cannot be entered twice
    again = client.post("/api/purchase-orders", json=body)
    assert again.status_code == 409 and po["po_id"] in again.json()["detail"]

    # quantity must be positive
    bad = client.patch(f"/api/drawings/{shaft['drawing_id']}", json={"quantity": 0})
    assert bad.status_code == 422
    ok = client.patch(f"/api/drawings/{shaft['drawing_id']}", json={"quantity": 5})
    assert ok.json()["net_value"] == 6000
