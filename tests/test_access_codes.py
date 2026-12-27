"""Access code-laryň saklanyşy (P1): plaintext ýok, diňe HMAC-SHA256 digest.

- DB-de plaintext kod saklanmaýar (`access_codes.code_hash`).
- Plaintext diňe döredilende bir gezek gaýtarylýar; sanawda maskalanýar.
- Möhlet, işjeňsizleşdirmek, ulanyş çägi we bädeş sarp etmek işleýär.
- Köne plaintext hatlar üçin migrasiýa bar.
"""
import json
import os
import threading
import time
import unittest

from _support import TestServer


class AccessCodeTest(unittest.TestCase):
    server = None
    owner = None

    @classmethod
    def setUpClass(cls):
        cls.server = TestServer()
        cls.owner, _ = cls.server.login('boss@example.com')

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def new_code(self, **body):
        payload = {'purpose': 'invite', 'role': 'teacher', 'minutes': 30, 'uses': 1}
        payload.update(body)
        data = self.server.ok('POST', '/api/admin/codes', payload, token=self.owner)
        return data['code']

    # ---------- saklanyşy ----------
    def test_plaintext_is_not_stored_in_database(self):
        created = self.new_code()
        code = created['code']
        self.assertTrue(code.startswith('BILIM-'))
        self.assertFalse(created.get('masked'))
        row = self.server.sql('SELECT code, code_hash FROM access_codes WHERE id = ?',
                              (created['id'],), fetch=True)[0]
        self.assertNotEqual(row['code'].strip(), code, 'plaintext kod DB-de galdy')
        self.assertFalse(row['code'].startswith('BILIM-'), row['code'])
        self.assertEqual(len(row['code_hash']), 64)
        # Faýlyň özünde-de (WAL bilen) plaintext ýok
        raw = b''
        for suffix in ('', '-wal', '-shm'):
            path = self.server.db + suffix
            if os.path.exists(path):
                with open(path, 'rb') as fh:
                    raw += fh.read()
        self.assertNotIn(code.encode('utf-8'), raw, 'plaintext kod faýlda duşdy')

    def test_list_is_masked_and_never_exposes_hash(self):
        created = self.new_code()
        data = self.server.ok('GET', '/api/admin/codes', token=self.owner)
        item = next(c for c in data['codes'] if c['id'] == created['id'])
        self.assertEqual(item['code'], '')
        self.assertTrue(item['masked'])
        self.assertNotIn('code_hash', item)
        row = self.server.sql('SELECT code_hash FROM access_codes WHERE id = ?',
                              (created['id'],), fetch=True)[0]
        self.assertNotIn(row['code_hash'], json.dumps(data))

    def test_plaintext_returned_once_and_still_usable(self):
        created = self.new_code()
        code = created['code']
        variants = (code.lower(), code.replace('-', ' '), '  ' + code + '  ')
        for variant in variants:
            preview = self.server.ok('POST', '/api/auth/access', {'code': variant})
            self.assertEqual(preview['role'], 'teacher')
            self.assertEqual(preview['usesLeft'], 1)
            self.assertEqual(preview['code'], code)

    # ---------- döwletler ----------
    def test_expired_code_is_rejected(self):
        created = self.new_code(minutes=5)
        self.server.sql('UPDATE access_codes SET expires = ? WHERE id = ?',
                        (int(time.time() * 1000) - 1000, created['id']))
        status, data = self.server.request('POST', '/api/auth/access', {'code': created['code']})
        self.assertEqual(status, 400)
        self.assertIn('gutardy', data['error'])

    def test_revoked_code_is_rejected(self):
        created = self.new_code()
        self.server.ok('DELETE', '/api/admin/codes/%d' % created['id'], token=self.owner)
        status, data = self.server.request('POST', '/api/auth/access', {'code': created['code']})
        self.assertEqual(status, 400)
        self.assertIn('işjeň däl', data['error'])

    def test_exhausted_code_is_rejected(self):
        course = json.loads(self.server.sql(
            "SELECT data FROM content WHERE kind = 'course' ORDER BY id LIMIT 1",
            fetch=True)[0]['data'])
        ccode = self.server.ok('POST', '/api/admin/codes', {
            'purpose': 'course', 'courseId': course['id'], 'minutes': 30, 'uses': 1},
            token=self.owner)['code']['code']
        stoken, _ = self.server.login('ac-student@example.com')
        status, data = self.server.request('POST', '/api/enroll/code', {'code': ccode}, token=stoken)
        self.assertEqual(status, 200, data)
        self.assertEqual(data['usesLeft'], 0)
        status, data = self.server.request('POST', '/api/enroll/code', {'code': ccode}, token=stoken)
        self.assertEqual(status, 400, data)
        self.assertIn('gutardy', data['error'])

    def test_concurrent_consumption_is_atomic(self):
        course = json.loads(self.server.sql(
            "SELECT data FROM content WHERE kind = 'course' ORDER BY id LIMIT 1",
            fetch=True)[0]['data'])
        created = self.server.ok('POST', '/api/admin/codes', {
            'purpose': 'course', 'courseId': course['id'], 'minutes': 30, 'uses': 1},
            token=self.owner)['code']
        code = created['code']
        tokens = []
        for i in range(6):
            tok, _ = self.server.login('ac-race-%d@example.com' % i)
            tokens.append(tok)
        results = []

        def worker(tok):
            status, _data = self.server.request('POST', '/api/enroll/code', {'code': code},
                                                token=tok)
            results.append(status)

        threads = [threading.Thread(target=worker, args=(t,)) for t in tokens]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(results.count(200), 1, 'kod birden köp gezek sarp edildi: %r' % results)
        row = self.server.sql('SELECT uses_left FROM access_codes WHERE id = ?',
                              (created['id'],), fetch=True)[0]
        self.assertEqual(row['uses_left'], 0)

    # ---------- köne plaintext hatlar üçin migrasiýa ----------
    def test_legacy_plaintext_code_is_self_healed(self):
        legacy_code = 'BILIM-LEGA-CY01'
        future = int(time.time() * 1000) + 3600 * 1000
        self.server.sql(
            "INSERT INTO access_codes(code, role, purpose, uses_total, uses_left, expires, "
            "created_by, created_by_name, created, revoked, note) "
            "VALUES (?, 'teacher', 'invite', 1, 1, ?, 1, 'Owner', ?, 0, '')",
            (legacy_code, future, int(time.time() * 1000)))
        status, preview = self.server.request('POST', '/api/auth/access', {'code': legacy_code})
        self.assertEqual(status, 200, preview)
        row = self.server.sql('SELECT code, code_hash FROM access_codes WHERE code_hash IS NOT NULL '
                              'ORDER BY id DESC LIMIT 1', fetch=True)[0]
        self.assertEqual(len(row['code_hash']), 64)
        self.assertFalse(row['code'].startswith('BILIM-'), row['code'])


class AccessCodeMigrationTest(unittest.TestCase):
    """Migrasiýa #4: köne plaintext kodlar hashlenýär, işjeň kodlar işlemegini dowam edýär."""

    def test_migration_hashes_plaintext_and_converts_pending_login(self):
        import hashlib
        import shutil
        import sqlite3
        import tempfile

        s1 = TestServer()
        try:
            legacy_code = 'BILIM-MIGR-AT01'
            future = int(time.time() * 1000) + 3600 * 1000
            now = int(time.time() * 1000)
            s1.sql(
                "INSERT INTO access_codes(code, role, purpose, uses_total, uses_left, expires, "
                "created_by, created_by_name, created, revoked, note) "
                "VALUES (?, 'teacher', 'invite', 1, 1, ?, 1, 'Owner', ?, 0, '')",
                (legacy_code, future, now))
            code_id = s1.sql('SELECT id FROM access_codes ORDER BY id DESC LIMIT 1', fetch=True)[0]['id']
            # Garaşýan giriş (köne formatda: access_code = plaintext kod)
            user_token, user = s1.login('migrate-user@example.com')
            salt = 'migsalt'
            code_hash = hashlib.sha256(('123456' + salt).encode()).hexdigest()
            s1.sql(
                "INSERT INTO email_codes(email, code_hash, salt, expires, attempts, created, role, "
                "access_code) VALUES (?, ?, ?, ?, 0, ?, 'teacher', ?)",
                ('migrate-user@example.com', code_hash, salt, future, now, legacy_code))
            # Migrasiýanyň işlemegi üçin wersiýany aýyr
            s1.sql('DELETE FROM schema_migrations WHERE version = 4')
            # Tutarli nusga (WAL bilen) → başga faýl
            tmp = tempfile.mkdtemp(prefix='bilim-migr-')
            copy_path = os.path.join(tmp, 'copy.db')
            src = sqlite3.connect(s1.db)
            dst = sqlite3.connect(copy_path)
            with dst:
                src.backup(dst)
            dst.close()
            src.close()
        finally:
            s1.stop()

        s2 = TestServer(db_path=copy_path)
        try:
            row = s2.sql('SELECT code, code_hash FROM access_codes WHERE id = ?', (code_id,),
                         fetch=True)[0]
            self.assertEqual(len(row['code_hash']), 64, 'kod hashlanmady')
            self.assertNotIn('MIGR', row['code'], 'plaintext kod pozulmady')
            pending = s2.sql("SELECT access_code FROM email_codes WHERE email = 'migrate-user@example.com'",
                             fetch=True)[0]
            self.assertEqual(pending['access_code'], 'id:%d' % code_id)
            # Işjeň kod işlemegini dowam edýär
            preview = s2.ok('POST', '/api/auth/access', {'code': legacy_code})
            self.assertEqual(preview['role'], 'teacher')
            # Garaşýan giriş gutarýar we kod sarp edilýär
            ver = s2.ok('POST', '/api/auth/verify',
                        {'email': 'migrate-user@example.com', 'code': '123456'})
            self.assertEqual(ver['user']['role'], 'teacher')
            left = s2.sql('SELECT uses_left FROM access_codes WHERE id = ?', (code_id,),
                          fetch=True)[0]['uses_left']
            self.assertEqual(left, 0)
        finally:
            s2.stop()
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    unittest.main()

