from pathlib import Path

from alembic import op

SQL_DIR = Path(__file__).resolve().parent.parent / "sql"


def run_sql_file(name: str) -> None:
    """Execute a whole .sql file (functions with $$ bodies included) in one round trip."""
    sql = (SQL_DIR / name).read_text(encoding="utf-8")
    # psycopg2 treats % as a parameter marker; double it so LIKE patterns reach Postgres intact
    op.get_bind().exec_driver_sql(sql.replace("%", "%%"))
