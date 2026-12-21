"""Read a customer's purchase-order PDF into a draft order.

Built for SAP-style purchase orders, where each line reads

    00010 7-100-200-301 SHAFT KEYED 3 PC 1,200.00 3,600.00

followed optionally by a delivery schedule line "3 Piece 10.04.2026". Text extraction
(pypdf) sometimes emits a field's value before its label ("4509990001PO Number:"), so
header fields are matched in both orders. Nothing is saved here: the result pre-fills
the new-order form and the user reviews it.
"""

from __future__ import annotations

import io
import re
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from pydantic import BaseModel
from pypdf import PdfReader

NUM = r"\d{1,3}(?:,\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?"
DATE = r"\d{2}[./-]\d{2}[./-]\d{4}"

LINE_RE = re.compile(
    rf"^(?P<item>\d{{5}})\s+(?P<part>\S+)\s+(?P<desc>.+?)\s+(?P<qty>{NUM})\s+(?P<unit>[A-Z]{{1,4}})\s+"
    rf"(?P<price>{NUM})\s+(?P<value>{NUM})\s*$"
)
SCHEDULE_RE = re.compile(rf"^(?P<qty>{NUM})\s+[A-Za-z]+\s+(?P<date>{DATE})\s*$")
TOTAL_RE = re.compile(rf"Total net item value.*?(?P<total>{NUM})\s*$|INRTotal net item value\s+(?P<total2>{NUM})")


class ParsedLine(BaseModel):
    item_no: str
    part_number: str
    description: str
    quantity: float
    unit: str
    unit_price: float
    net_value: float
    delivery_date: date | None = None
    hsn_code: str | None = None


class ParsedPurchaseOrder(BaseModel):
    customer_po_number: str | None = None
    po_date: date | None = None
    receiving_date: date | None = None
    deadline_date: date | None = None
    company_name: str | None = None
    company_gstin: str | None = None
    contact_person: str | None = None
    contact_email: str | None = None
    contact_phone: str | None = None
    payment_terms: str | None = None
    delivery_terms: str | None = None
    currency: str = "INR"
    total: float | None = None
    lines: list[ParsedLine] = []
    warnings: list[str] = []


def _num(s: str) -> float:
    try:
        return float(Decimal(s.replace(",", "")))
    except InvalidOperation:
        return 0.0


def _date(s: str | None) -> date | None:
    if not s:
        return None
    for fmt in ("%d.%m.%Y", "%d/%m/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            pass
    return None


def _field(text: str, label: str, value: str) -> str | None:
    """`label: value` or, as pypdf sometimes emits it, `valuelabel:` on one line."""
    # stay on one line: a value on the next line belongs to another field
    m = re.search(rf"{label}[ \t]*:?[ \t]*(?P<v>{value})", text) or re.search(rf"(?P<v>{value})[ \t]*{label}", text)
    return m.group("v").strip() if m else None


def extract_text(pdf_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(pdf_bytes))
    return "\n".join((page.extract_text() or "") for page in reader.pages)


def parse_text(text: str) -> ParsedPurchaseOrder:
    po = ParsedPurchaseOrder()
    lines = [l.rstrip() for l in text.splitlines() if l.strip()]

    po.customer_po_number = _field(text, r"PO Number", r"\d{6,}")
    # the order date is the bare "Date:" field (not "Receiving Date" or "Delivery date")
    m = re.search(rf"(?m)^[ \t]*(?:Date[ \t]*:[ \t]*(?P<a>{DATE})|(?P<b>{DATE})[ \t]*Date[ \t]*:)", text)
    po.po_date = _date((m["a"] or m["b"]) if m else None)
    po.receiving_date = _date(_field(text, r"Receiving Date", DATE))
    po.contact_person = _field(text, r"Contact person", r"[A-Z][A-Z .]+[A-Z]")
    po.contact_email = _field(text, r"E-Mail", r"[\w.+-]+@[\w-]+\.[\w.]+")
    po.contact_phone = _field(text, r"Telephone", r"[+\d][\d -]{6,}\d")
    po.company_gstin = _field(text, r"Our GSTIN number is", r"\d{2}[A-Z0-9]{13}")

    m = re.search(r"Delivery Condition\s*:\s*(.+)", text)
    po.delivery_terms = m.group(1).strip() if m else None
    po.payment_terms = _field(text, r"Terms of Payment", r"\d+ days? net|[^\n:]{3,40}?(?=\s*Terms of Payment|$)")
    if po.payment_terms and "Terms of Payment" in po.payment_terms:
        po.payment_terms = None

    # buyer: the first line of the document is the issuing company
    for l in lines[:5]:
        candidate = l.strip().rstrip(".").strip()
        if re.search(r"\b(Limited|Ltd|Pvt|Private|LLP|Inc|GmbH|Corporation|Company)\b", candidate, re.I) and len(candidate) < 90:
            po.company_name = candidate
            break

    # line items and their delivery schedules
    current: ParsedLine | None = None
    for l in lines:
        m = LINE_RE.match(l.strip())
        if m:
            current = ParsedLine(
                item_no=m["item"],
                part_number=m["part"],
                description=re.sub(r"\s+", " ", m["desc"]).strip(),
                quantity=_num(m["qty"]),
                unit=m["unit"],
                unit_price=_num(m["price"]),
                net_value=_num(m["value"]),
            )
            po.lines.append(current)
            continue
        if current is None:
            continue
        s = SCHEDULE_RE.match(l.strip())
        if s and current.delivery_date is None:
            current.delivery_date = _date(s["date"])
            continue
        h = re.search(r"(\d{6,8})\s*HSN code|HSN code\s*:?\s*(\d{6,8})", l)
        if h:
            current.hsn_code = h.group(1) or h.group(2)

    t = TOTAL_RE.search(text)
    if t:
        po.total = _num(t["total"] or t["total2"])

    # items without their own schedule are due on the receiving date
    for ln in po.lines:
        if ln.delivery_date is None:
            ln.delivery_date = po.receiving_date
    due = [ln.delivery_date for ln in po.lines if ln.delivery_date]
    po.deadline_date = max(due) if due else po.receiving_date

    # sanity checks the user should see
    if not po.lines:
        po.warnings.append("No line items were recognised. Add the parts by hand.")
    if po.total is not None and po.lines:
        lines_sum = round(sum(ln.net_value for ln in po.lines), 2)
        if abs(lines_sum - po.total) > 0.5:
            po.warnings.append(f"Line items add up to {lines_sum:,.2f} but the PDF total is {po.total:,.2f}.")
    for ln in po.lines:
        if abs(ln.quantity * ln.unit_price - ln.net_value) > 0.5:
            po.warnings.append(f"Item {ln.item_no}: {ln.quantity:g} × {ln.unit_price:,.2f} does not equal {ln.net_value:,.2f}.")
    if not po.customer_po_number:
        po.warnings.append("The PO number was not found.")
    if not po.deadline_date:
        po.warnings.append("No delivery date was found. Pick a deadline.")
    return po


def parse_pdf(pdf_bytes: bytes) -> ParsedPurchaseOrder:
    text = extract_text(pdf_bytes)
    if len(text.strip()) < 50:
        po = ParsedPurchaseOrder()
        po.warnings.append("This PDF has no readable text (it may be a scan). Enter the order by hand.")
        return po
    return parse_text(text)
