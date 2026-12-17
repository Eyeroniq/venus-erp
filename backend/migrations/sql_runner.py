from pathlib import Path

from alembic import op

SQL_DIR = Path(__file__).resolve().parent.parent / "sql"


def run_sql_file(name: str) -> None:
    """Execute a whole .sql file (functions with $$ bodies included) in one round trip."""
    op.get_bind().exec_driver_sql((SQL_DIR / name).read_text(encoding="utf-8"))
