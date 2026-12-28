"""Tests for SQLite connection and transaction lifecycle."""
import os
import tempfile
import unittest

from app.database import Database


class DatabaseConnectionTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="bilim-db-")
        self.path = os.path.join(self.tmp.name, "test.db")
        self.database = Database(self.path)

    def tearDown(self):
        self.tmp.cleanup()

    def test_connection_enables_required_pragmas(self):
        with self.database.connect() as conn:
            self.assertEqual(conn.execute("PRAGMA foreign_keys").fetchone()[0], 1)
            self.assertEqual(conn.execute("PRAGMA busy_timeout").fetchone()[0], 6000)
            self.assertEqual(conn.execute("PRAGMA journal_mode").fetchone()[0].lower(), "wal")

    def test_context_commits_on_success(self):
        with self.database.connect() as conn:
            conn.execute("CREATE TABLE sample (value INTEGER)")
            conn.execute("INSERT INTO sample VALUES (7)")
        with self.database.connect() as conn:
            self.assertEqual(conn.execute("SELECT value FROM sample").fetchone()[0], 7)

    def test_context_rolls_back_on_exception(self):
        with self.database.connect() as conn:
            conn.execute("CREATE TABLE sample (value INTEGER)")
        with self.assertRaises(RuntimeError):
            with self.database.connect() as conn:
                conn.execute("INSERT INTO sample VALUES (9)")
                raise RuntimeError("rollback")
        with self.database.connect() as conn:
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM sample").fetchone()[0], 0)

    def test_immediate_mode_starts_write_transaction(self):
        with self.database.connect(immediate=True) as conn:
            self.assertTrue(conn.in_transaction)

    def test_missing_path_is_rejected(self):
        with self.assertRaises(ValueError):
            Database("")


if __name__ == "__main__":
    unittest.main()
