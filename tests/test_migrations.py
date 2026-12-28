"""Tests for versioned database migrations and initial content seeding."""
import json
import os
import tempfile
import unittest
import sqlite3

from app.database_migrations import run_migrations
from app.content_seed import seed_content
from app.services import access_codes


class MigrationTest(unittest.TestCase):
    def setUp(self):
        self.conn = sqlite3.connect(':memory:')
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript("""
            CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied INTEGER NOT NULL);
            CREATE TABLE progress (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL);
            CREATE TABLE xp_events (
                user_id INTEGER NOT NULL, event_id TEXT NOT NULL, kind TEXT NOT NULL,
                amount INTEGER NOT NULL, entity TEXT NOT NULL, created INTEGER NOT NULL,
                UNIQUE(user_id, event_id)
            );
            CREATE TABLE attendance (id INTEGER PRIMARY KEY, marked_by INTEGER);
            CREATE TABLE sessions (token TEXT PRIMARY KEY, created INTEGER NOT NULL, expires INTEGER);
            CREATE TABLE access_codes (
                id INTEGER PRIMARY KEY, code TEXT NOT NULL, code_hash TEXT
            );
            CREATE TABLE email_codes (email TEXT PRIMARY KEY, access_code TEXT);
        """)

    def tearDown(self):
        self.conn.close()

    def test_migrations_transform_legacy_data_and_are_idempotent(self):
        self.conn.execute("INSERT INTO progress VALUES (1, ?)", (json.dumps({"xp": 25}),))
        self.conn.executemany(
            "INSERT INTO attendance(id, marked_by) VALUES (?, ?)",
            [(1, None), (2, 0), (3, 7)],
        )
        self.conn.execute("INSERT INTO sessions VALUES ('old', 1000, NULL)")
        raw_code = "BILIM-ABCD-EFGH"
        previous_pepper = access_codes._pepper_cache
        access_codes._pepper_cache = "isolated-test-pepper"
        try:
            digest = access_codes.code_digest(raw_code)
            self.conn.execute("INSERT INTO access_codes VALUES (1, ?, NULL)", (raw_code,))
            self.conn.execute("INSERT INTO email_codes VALUES ('student@example.com', ?)", (raw_code,))
            run_migrations(self.conn, access_codes, 86400000, now=5000)
            run_migrations(self.conn, access_codes, 86400000, now=6000)
        finally:
            access_codes._pepper_cache = previous_pepper

        xp = self.conn.execute("SELECT amount FROM xp_events WHERE user_id=1").fetchone()
        self.assertEqual(xp["amount"], 25)
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM attendance").fetchone()[0], 1)
        self.assertEqual(self.conn.execute("SELECT expires FROM sessions").fetchone()[0], 86401000)
        code = self.conn.execute("SELECT code, code_hash FROM access_codes").fetchone()
        self.assertEqual(code["code_hash"], digest)
        self.assertTrue(code["code"].startswith("h:"))
        self.assertEqual(
            self.conn.execute("SELECT access_code FROM email_codes").fetchone()[0],
            "id:1",
        )
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM schema_migrations").fetchone()[0], 4)


class ContentSeedTest(unittest.TestCase):
    def test_seeds_empty_content_once_and_preserves_existing_rows(self):
        with tempfile.TemporaryDirectory(prefix="bilim-seed-") as root:
            with open(os.path.join(root, "seed.json"), "w", encoding="utf-8") as fh:
                json.dump({"courses": [{"id": "math", "title": "Math"}]}, fh)
            conn = sqlite3.connect(":memory:")
            conn.row_factory = sqlite3.Row
            conn.execute("""
                CREATE TABLE content (
                    id INTEGER PRIMARY KEY, kind TEXT, key TEXT, title TEXT,
                    data TEXT, sort INTEGER, created INTEGER, updated INTEGER
                )
            """)
            clock = lambda: 12345
            self.assertEqual(seed_content(conn, root, clock), 1)
            self.assertEqual(seed_content(conn, root, clock), 0)
            row = conn.execute("SELECT kind, key, title, created FROM content").fetchone()
            self.assertEqual(tuple(row), ("course", "math", "Math", 12345))
            conn.close()


if __name__ == "__main__":
    unittest.main()
