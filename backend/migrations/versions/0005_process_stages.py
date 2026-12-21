"""Shop-floor stages (1-8) for order lines, with history; job card row 28

Revision ID: 0005_process_stages
Revises: 0004_job_cards
Create Date: 2026-12-21
"""
from alembic import op

from migrations.sql_runner import run_sql_file

revision = "0005_process_stages"
down_revision = "0004_job_cards"
branch_labels = None
depends_on = None


def upgrade() -> None:
    run_sql_file("005_process_stages.sql")


def downgrade() -> None:
    op.execute("DELETE FROM processes WHERE machine_name = 'Surface Treatment' AND process_name = 'Surface treatment'")
    op.execute("DROP TABLE IF EXISTS drawing_stage_history")
    op.execute("DROP INDEX IF EXISTS idx_drawings_stage")
    op.execute("ALTER TABLE drawings DROP COLUMN stage, DROP COLUMN stage_details, DROP COLUMN stage_updated_at")
