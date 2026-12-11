import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator, Optional, Sequence

try:
    import psycopg
    from psycopg.rows import dict_row
except ImportError:  # pragma: no cover - optional unless PostgreSQL is used
    psycopg = None
    dict_row = None

SCHEMA_STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        active_agent_id TEXT NOT NULL DEFAULT 'general',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        agent_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        image_ids_json TEXT NOT NULL DEFAULT '[]',
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_messages_conv_agent_created
        ON messages (conversation_id, agent_id, created_at)
    """,
    """
    CREATE TABLE IF NOT EXISTS uploaded_images (
        id TEXT PRIMARY KEY,
        filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        file_path TEXT NOT NULL,
        created_at TEXT NOT NULL
    )
    """,
]


class _PostgresConnectionAdapter:
    """Adapts `?` positional placeholders to psycopg `%s` placeholders."""

    def __init__(self, conn: Any):
        self._conn = conn

    def execute(self, sql: str, params: Sequence[Any] = ()) -> Any:
        pg_sql = sql.replace("?", "%s")
        return self._conn.execute(pg_sql, params)


class Database:
    """Unified database wrapper supporting PostgreSQL (DATABASE_URL) and SQLite fallback."""

    def __init__(self, db_path: Optional[Path] = None, database_url: str = ""):
        self.database_url = (database_url or "").strip()
        if self.database_url.startswith("postgres://"):
            self.database_url = "postgresql://" + self.database_url[len("postgres://") :]

        self.is_postgres = self.database_url.startswith("postgresql://")
        self.backend_name = "postgresql" if self.is_postgres else "sqlite"

        if self.is_postgres:
            if psycopg is None:
                raise RuntimeError(
                    "PostgreSQL DATABASE_URL is configured, but 'psycopg' is not installed. "
                    "Run: pip install psycopg[binary]"
                )
            self.db_path = None
        else:
            if db_path is None:
                raise ValueError("db_path is required when DATABASE_URL is not set.")
            self.db_path = Path(db_path)
            self.db_path.parent.mkdir(parents=True, exist_ok=True)

        self.init_schema()

    @contextmanager
    def connection(self) -> Iterator[Any]:
        if self.is_postgres:
            conn = psycopg.connect(self.database_url, row_factory=dict_row)
            try:
                yield _PostgresConnectionAdapter(conn)
                conn.commit()
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()
        else:
            conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys = ON;")
            try:
                yield conn
                conn.commit()
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    def init_schema(self) -> None:
        with self.connection() as conn:
            if not self.is_postgres:
                conn.execute("PRAGMA journal_mode = WAL;")
            for stmt in SCHEMA_STATEMENTS:
                conn.execute(stmt)

    def ping(self) -> bool:
        try:
            with self.connection() as conn:
                conn.execute("SELECT 1").fetchone()
            return True
        except Exception:
            return False
