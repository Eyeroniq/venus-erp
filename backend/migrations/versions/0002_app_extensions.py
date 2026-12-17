"""App extensions: contact/profile/inventory fields and quality_issues table

Revision ID: 0002_app_extensions
Revises: 0001_reference_schema
Create Date: 2026-12-17
"""
from alembic import op

from migrations.sql_runner import run_sql_file

revision = "0002_app_extensions"
down_revision = "0001_reference_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    run_sql_file("002_app_extensions.sql")


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS quality_issues CASCADE")
    op.execute("DROP FUNCTION IF EXISTS generate_issue_id() CASCADE")
    op.execute("ALTER TABLE users DROP COLUMN full_name, DROP COLUMN email, DROP COLUMN position")
    op.execute("ALTER TABLE inventory DROP COLUMN category, DROP COLUMN unit, DROP COLUMN location")
    op.execute("ALTER TABLE purchase_orders DROP COLUMN notes")
    op.execute(
        "ALTER TABLE companies DROP COLUMN contact_person, DROP COLUMN email, DROP COLUMN phone, DROP COLUMN is_active"
    )
