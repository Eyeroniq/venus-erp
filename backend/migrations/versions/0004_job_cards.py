"""Job cards (VE/QA/04) with process rows and drawing PDF; process master and operator roles

Revision ID: 0004_job_cards
Revises: 0003_order_line_items
Create Date: 2026-12-21
"""
from alembic import op

from migrations.sql_runner import run_sql_file

revision = "0004_job_cards"
down_revision = "0003_order_line_items"
branch_labels = None
depends_on = None


def upgrade() -> None:
    run_sql_file("004_job_cards.sql")


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS job_card_operations CASCADE")
    op.execute("DROP TABLE IF EXISTS job_cards CASCADE")
    op.execute("DROP FUNCTION IF EXISTS generate_job_card_id() CASCADE")
    op.execute("DROP TABLE IF EXISTS user_processes CASCADE")
    op.execute("DROP TABLE IF EXISTS processes CASCADE")
