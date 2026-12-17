"""Reference schema from erp.venusengg.com (database/db.sql)

Revision ID: 0001_reference_schema
Revises:
Create Date: 2026-12-17
"""
from alembic import op

from migrations.sql_runner import run_sql_file

revision = "0001_reference_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    run_sql_file("001_reference_schema.sql")


def downgrade() -> None:
    for stmt in [
        "DROP VIEW IF EXISTS overdue_tasks CASCADE",
        "DROP VIEW IF EXISTS active_tasks CASCADE",
        "DROP TABLE IF EXISTS task_materials CASCADE",
        "DROP TABLE IF EXISTS drawing_task_types CASCADE",
        "DROP TABLE IF EXISTS tasks CASCADE",
        "DROP TABLE IF EXISTS inventory CASCADE",
        "DROP TABLE IF EXISTS users CASCADE",
        "DROP TABLE IF EXISTS task_groups CASCADE",
        "DROP TABLE IF EXISTS drawings CASCADE",
        "DROP TABLE IF EXISTS purchase_orders CASCADE",
        "DROP TABLE IF EXISTS companies CASCADE",
        "DROP TABLE IF EXISTS user_groups CASCADE",
        "DROP SEQUENCE IF EXISTS task_groups_task_type_id_seq CASCADE",
        "DROP SEQUENCE IF EXISTS user_groups_id_seq CASCADE",
        "DROP FUNCTION IF EXISTS generate_material_id() CASCADE",
        "DROP FUNCTION IF EXISTS generate_company_id() CASCADE",
        "DROP FUNCTION IF EXISTS generate_user_id() CASCADE",
        "DROP FUNCTION IF EXISTS generate_task_id() CASCADE",
        "DROP FUNCTION IF EXISTS generate_drawing_id() CASCADE",
        "DROP FUNCTION IF EXISTS generate_po_id() CASCADE",
        "DROP FUNCTION IF EXISTS update_updated_at_column() CASCADE",
    ]:
        op.execute(stmt)
