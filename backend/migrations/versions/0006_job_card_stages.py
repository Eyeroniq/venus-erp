"""Job card rows linked to shop-floor stages: process stage, row needed/done; one card per line

Revision ID: 0006_job_card_stages
Revises: 0005_process_stages
Create Date: 2026-12-22
"""
from alembic import op

from migrations.sql_runner import run_sql_file

revision = "0006_job_card_stages"
down_revision = "0005_process_stages"
branch_labels = None
depends_on = None


def upgrade() -> None:
    run_sql_file("006_job_card_stages.sql")


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS uq_job_cards_drawing")
    op.execute("ALTER TABLE job_card_operations DROP COLUMN stage, DROP COLUMN required, DROP COLUMN done")
    op.execute("ALTER TABLE processes DROP COLUMN stage")
