"""Çäklendiriji (P1): «sanap-goý» ädimi atomik bolmaly.

Bir wagtda gelen soraglar sanyň barlagyny geçip, çäkden köp bellik ýazyp
bilmeýär (`BEGIN IMMEDIATE` + bitewi tranzaksiýa).
"""
import os
import sqlite3
import sys
import tempfile
import threading
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from app.security.rate_limit import RateLimiter   # noqa: E402
from _support import TestServer                    # noqa: E402


class RateLimitUnitTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix='bilim-rl-')
        self.db = os.path.join(self.dir, 'rl.db')
        conn = sqlite3.connect(self.db)
        conn.execute('CREATE TABLE rate_limits (key TEXT NOT NULL, ts INTEGER NOT NULL)')
        conn.commit()
        conn.close()

    def tearDown(self):
        import shutil
        shutil.rmtree(self.dir, ignore_errors=True)

    def conn(self):
        conn = sqlite3.connect(self.db, timeout=10)
        conn.row_factory = sqlite3.Row
        return conn

    def test_allow_is_atomic_under_concurrency(self):
        limit, workers = 3, 12
        results = []
        lock = threading.Lock()
        barrier = threading.Barrier(workers)

        def worker():
            conn = self.conn()
            try:
                rl = RateLimiter(conn)
                barrier.wait()
                ok = rl.allow('k', limit, 60000)
            except Exception as exc:      # noqa: BLE001
                ok = 'err:%s' % exc
            finally:
                conn.close()
            with lock:
                results.append(ok)

        threads = [threading.Thread(target=worker) for _ in range(workers)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        allowed = [r for r in results if r is True]
        self.assertEqual(len(allowed), limit, 'çäkden geçildi: %r' % results)
        conn = self.conn()
        n = conn.execute("SELECT COUNT(*) FROM rate_limits WHERE key = 'k'").fetchone()[0]
        conn.close()
        self.assertEqual(n, limit)

    def test_allow_inside_open_transaction_does_not_fail(self):
        conn = self.conn()
        try:
            conn.execute('BEGIN IMMEDIATE')
            rl = RateLimiter(conn)
            self.assertTrue(rl.allow('t', 1, 60000))
            self.assertFalse(rl.allow('t', 1, 60000))
            self.assertTrue(conn.in_transaction, 'içerki çagyryş daşarky tranzaksiýany ýapdy')
            conn.commit()
        finally:
            conn.close()

    def test_release_frees_one_slot(self):
        conn = self.conn()
        try:
            rl = RateLimiter(conn)
            self.assertTrue(rl.allow('r', 1, 60000))
            self.assertFalse(rl.allow('r', 1, 60000))
            self.assertTrue(rl.release('r'))
            self.assertTrue(rl.allow('r', 1, 60000), 'boşadylan ýer gaýtadan ulanylmaly')
        finally:
            conn.close()

    def test_state_survives_new_connection(self):
        conn = self.conn()
        rl = RateLimiter(conn)
        for _ in range(2):
            self.assertTrue(rl.allow('p', 2, 60000))
        conn.close()
        conn2 = self.conn()
        self.assertFalse(RateLimiter(conn2).allow('p', 2, 60000),
                         'çäk täze birikmede ýatdan bilen ýitdi')
        conn2.close()


class RateLimitHttpTest(unittest.TestCase):
    """HTTP derejesinde: kiçi çäk bilen paralel soraglar."""

    server = None

    @classmethod
    def setUpClass(cls):
        cls.server = TestServer(BILIM_RL_ACCESS_MAX='3')

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def test_parallel_requests_never_exceed_limit(self):
        workers = 10
        results = []
        lock = threading.Lock()
        barrier = threading.Barrier(workers)

        def worker(i):
            barrier.wait()
            status, _data = self.server.request('POST', '/api/auth/access',
                                                {'code': 'BILIM-%04d-%04d' % (i, i)})
            with lock:
                results.append(status)

        threads = [threading.Thread(target=worker, args=(i,)) for i in range(workers)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        allowed = [s for s in results if s != 429]
        self.assertEqual(len(allowed), 3, 'çäkden geçildi: %r' % results)
        self.assertEqual(results.count(429), workers - 3)


if __name__ == '__main__':
    unittest.main()
