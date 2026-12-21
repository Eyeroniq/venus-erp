"""Order line items: quantity, price and delivery date per drawing; customer PO fields

Revision ID: 0003_order_line_items
Revises: 0002_app_extensions
Create Date: 2026-12-21
"""
from alembic import op

from migrations.sql_runner import run_sql_file

revision = "0003_order_line_items"
down_revision = "0002_app_extensions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    run_sql_file("003_order_line_items.sql")


def downgrade() -> None:
    op.execute("ALTER TABLE companies DROP COLUMN gstin")
    op.execute(
        "ALTER TABLE drawings DROP COLUMN item_no, DROP COLUMN part_number, DROP COLUMN quantity, "
        "DROP COLUMN unit, DROP COLUMN unit_price, DROP COLUMN delivery_date, DROP COLUMN hsn_code"
    )
    op.execute("DROP INDEX IF EXISTS uq_purchase_orders_customer_po")
    op.execute(
        "ALTER TABLE purchase_orders DROP COLUMN customer_po_number, DROP COLUMN po_date, "
        "DROP COLUMN payment_terms, DROP COLUMN delivery_terms, DROP COLUMN currency, DROP COLUMN source_file"
    )
