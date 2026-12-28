"""Tests for idempotent compatibility upgrades of legacy SQLite schemas."""
import sqlite3
import unittest

from app.database_bootstrap import ensure_compatibility_columns


class DatabaseBootstrapTest(unittest.TestCase):
    def setUp(self):
        self.conn = sqlite3.connect(':memory:')
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript("""
            CREATE TABLE messages (id INTEGER PRIMARY KEY);
            CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT);
            CREATE TABLE content (id INTEGER PRIMARY KEY);
            CREATE TABLE access_codes (id INTEGER PRIMARY KEY, code TEXT);
            CREATE TABLE email_codes (email TEXT PRIMARY KEY);
            CREATE TABLE progress (user_id INTEGER PRIMARY KEY);
            CREATE TABLE sessions (token TEXT PRIMARY KEY, user_id INTEGER, created INTEGER);
            CREATE TABLE progress_sessions (sid TEXT PRIMARY KEY, user_id INTEGER, kind TEXT, ref TEXT, started INTEGER, expires INTEGER, created INTEGER);
        """)

    def tearDown(self):
        self.conn.close()

    def test_adds_legacy_columns_and_indexes(self):
        ensure_compatibility_columns(self.conn)
        expected = {
            'messages': {'kind', 'meta'},
            'users': {'code', 'perms'},
            'content': {'owner_id', 'owner_name', 'owner_role'},
            'access_codes': {'meta', 'code_hash'},
            'email_codes': {'access_code'},
            'progress': {'rev'},
            'sessions': {'expires'},
            'progress_sessions': {'payload'},
        }
        for table, names in expected.items():
            actual = {row['name'] for row in self.conn.execute('PRAGMA table_info(%s)' % table)}
            self.assertTrue(names.issubset(actual), table)
        indexes = {row['name'] for row in self.conn.execute(
            "SELECT name FROM sqlite_master WHERE type='index'"
        )}
        self.assertTrue({
            'idx_access_codes_hash', 'idx_sessions_user',
            'idx_sessions_expires', 'idx_users_code',
        }.issubset(indexes))

    def test_upgrade_is_idempotent(self):
        ensure_compatibility_columns(self.conn)
        ensure_compatibility_columns(self.conn)
        self.assertIn('expires', {
            row['name'] for row in self.conn.execute('PRAGMA table_info(sessions)')
        })


if __name__ == '__main__':
    unittest.main()
