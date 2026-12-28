"""SQLite connection lifecycle and transaction handling for BILIM."""
import sqlite3


class _DatabaseHandle:
    """Context-managed SQLite connection with explicit commit/rollback."""

    def __init__(self, path, immediate=False):
        self._path = path
        self._immediate = immediate
        self.conn = None

    def __enter__(self):
        conn = sqlite3.connect(self._path, timeout=6)
        conn.row_factory = sqlite3.Row
        conn.execute('PRAGMA journal_mode=WAL')
        conn.execute('PRAGMA foreign_keys=ON')
        conn.execute('PRAGMA busy_timeout=6000')
        if self._immediate:
            conn.execute('BEGIN IMMEDIATE')
        self.conn = conn
        return conn

    def __exit__(self, exc_type, exc, tb):
        conn = self.conn
        if conn is None:
            return False
        try:
            if exc_type is None:
                conn.commit()
            else:
                conn.rollback()
        except Exception:
            pass
        finally:
            try:
                conn.close()
            except Exception:
                pass
        return False


class Database:
    """Factory for connections using one configured database path."""

    def __init__(self, path):
        if not path:
            raise ValueError("A database path is required")
        self.path = path

    def connect(self, immediate=False):
        return _DatabaseHandle(self.path, immediate=immediate)
