"""Birlik synaglary: parol hash-lary, çäklendiriji, sazlamalar (serwersiz)."""
import os
import sqlite3
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from app import config as cfg                      # noqa: E402
from app.security import passwords                 # noqa: E402
from app.security.rate_limit import RateLimiter    # noqa: E402


class PasswordTest(unittest.TestCase):
    def test_hash_format_contains_algorithm_and_iterations(self):
        salt, stored = passwords.hash_password('Parol12345', iterations=150000)
        self.assertTrue(stored.startswith('pbkdf2_sha256$150000$'))
        self.assertTrue(passwords.verify_password('Parol12345', salt, stored))
        self.assertFalse(passwords.verify_password('Parol12346', salt, stored))

    def test_salt_is_stored_separately_and_random(self):
        salt1, stored1 = passwords.hash_password('Parol12345', iterations=120000)
        salt2, stored2 = passwords.hash_password('Parol12345', iterations=120000)
        self.assertNotEqual(salt1, salt2)
        self.assertNotEqual(stored1, stored2)
        self.assertNotIn(salt1, stored1)

    def test_legacy_hash_still_verifies(self):
        import hashlib
        salt = 'abc123'
        legacy = hashlib.pbkdf2_hmac('sha256', b'kotu1', salt.encode(), 120000).hex()
        self.assertTrue(passwords.verify_password('kotu1', salt, legacy))
        self.assertFalse(passwords.verify_password('kotu2', salt, legacy))
        self.assertTrue(passwords.needs_rehash(legacy, iterations=260000))

    def test_garbage_hash_never_verifies(self):
        for stored in ('', 'nonsense', 'pbkdf2_sha256$abc$xyz', None):
            self.assertFalse(passwords.verify_password('x', 'salt', stored))

    def test_password_policy(self):
        self.assertTrue(passwords.password_problem('1234', 8))
        self.assertTrue(passwords.password_problem('abcd123', 8))
        self.assertTrue(passwords.password_problem('parol123', 8))
        self.assertTrue(passwords.password_problem(' Parol123 ', 8))
        self.assertEqual(passwords.password_problem('Parol12345', 8), '')


class RateLimitTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix='bilim-rl-')
        self.conn = sqlite3.connect(os.path.join(self.tmp, 'rl.db'))
        self.conn.row_factory = sqlite3.Row
        self.conn.execute('CREATE TABLE rate_limits (key TEXT NOT NULL, ts INTEGER NOT NULL)')
        self.rl = RateLimiter(self.conn)

    def tearDown(self):
        self.conn.close()
        import shutil
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_allow_and_block(self):
        for _ in range(3):
            self.assertTrue(self.rl.allow('k', 3, 60000))
        self.assertFalse(self.rl.allow('k', 3, 60000))
        self.assertEqual(self.rl.count('k', 60000), 3)

    def test_keys_are_independent(self):
        self.assertTrue(self.rl.allow('a', 1, 60000))
        self.assertFalse(self.rl.allow('a', 1, 60000))
        self.assertTrue(self.rl.allow('b', 1, 60000))

    def test_expired_hits_do_not_count(self):
        self.rl.hit('k', 1000, now=1)          # örän köne bellik
        self.assertEqual(self.rl.count('k', 1000, now=5000), 0)
        self.assertFalse(self.rl.blocked('k', 1, 1000))
        self.rl.hit('k', 1000)                 # häzirki bellik
        self.assertTrue(self.rl.blocked('k', 1, 1000))

    def test_cleanup_removes_old_rows(self):
        self.rl.hit('old', 60000, now=1)
        self.rl.hit('new', 60000)
        RateLimiter.cleanup(self.conn, 60000)
        self.assertEqual(self.rl.count('old', 10 ** 9), 0)
        self.assertEqual(self.rl.count('new', 10 ** 9), 1)

    def test_hits_per_key_are_capped(self):
        for _ in range(50):
            self.rl.hit('k', 3600000, cap=5)
        n = self.conn.execute("SELECT COUNT(*) FROM rate_limits WHERE key = 'k'").fetchone()[0]
        self.assertLessEqual(n, 5)


class ConfigTest(unittest.TestCase):
    def test_production_requires_mail_and_owner(self):
        problems = cfg.production_problems(False, ())
        self.assertEqual(len(problems), 2)
        self.assertEqual(cfg.production_problems(True, ('boss@example.com',)), [])


if __name__ == '__main__':
    unittest.main()
