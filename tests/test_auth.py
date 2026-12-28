"""Autentifikasiýa: parol syýasaty, kod akymy, sessiýa möhleti, hash migrasiýasy."""
import hashlib
import unittest

from _support import TestServer


class AuthTest(unittest.TestCase):
    server = None

    @classmethod
    def setUpClass(cls):
        cls.server = TestServer()

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    # ---------- parol we hasap döretmek ----------
    def test_new_account_requires_strong_password(self):
        status, data = self.server.request('POST', '/api/auth', {
            'identifier': 'short-pass@example.com', 'password': '1234', 'role': 'student'})
        self.assertEqual(status, 400)
        self.assertIn('error', data)

        status, data = self.server.request('POST', '/api/auth', {
            'identifier': 'short-pass@example.com', 'password': 'abcd123', 'role': 'student'})
        self.assertEqual(status, 400)
        self.assertIn('8', data['error'])

    def test_invalid_email_and_identifier(self):
        status, _ = self.server.request('POST', '/api/auth', {
            'identifier': 'not-an-email', 'password': 'Parol12345'})
        self.assertEqual(status, 400)
        status, _ = self.server.request('POST', '/api/auth', {
            'identifier': '999999', 'password': 'Parol12345'})
        self.assertEqual(status, 404)

    def test_full_login_flow_and_logout(self):
        token, user = self.server.login('flow@example.com')
        self.assertEqual(user['role'], 'student')
        self.assertTrue(user.get('code'))
        me = self.server.ok('GET', '/api/me', token=token)
        self.assertEqual(me['user']['email'], 'flow@example.com')
        self.server.ok('POST', '/api/logout', {}, token=token)
        status, _ = self.server.request('GET', '/api/me', token=token)
        self.assertEqual(status, 401, 'çykyşdan soň token işleýär')

    def test_existing_account_login_does_not_send_an_email_code(self):
        """Täze hasap e-poçta bilen tassyklanýar; soňky giriş parol bilen derrew bolýar."""
        self.server.login('fast-login@example.com')
        status, data = self.server.request('POST', '/api/auth', {
            'identifier': 'fast-login@example.com', 'password': 'Parol12345'})
        self.assertEqual(status, 200, data)
        self.assertTrue(data.get('token'))
        self.assertFalse(data.get('needCode', False))
        self.assertFalse(data.get('created', True))

    def test_wrong_password_and_wrong_code(self):
        self.server.login('wrongpw@example.com')
        status, data = self.server.request('POST', '/api/auth', {
            'identifier': 'wrongpw@example.com', 'password': 'NadogryParol1'})
        self.assertEqual(status, 401)
        status, res = self.server.request('POST', '/api/auth', {
            'identifier': 'wrongpw@example.com', 'password': 'Parol12345'})
        self.assertEqual(status, 200)
        self.assertTrue(res.get('token'))
        self.assertFalse(res.get('needCode', False))
        status, data = self.server.request('POST', '/api/auth/verify', {
            'email': 'wrongpw@example.com', 'code': '000000'})
        self.assertEqual(status, 400)
        self.assertIn('tapylmady', data['error'])

    def test_code_cannot_be_reused(self):
        status, res = self.server.request('POST', '/api/auth', {
            'identifier': 'reuse@example.com', 'password': 'Parol12345'})
        code = res['devCode']
        status, _ = self.server.request('POST', '/api/auth/verify', {
            'email': 'reuse@example.com', 'code': code})
        self.assertEqual(status, 200)
        status, data = self.server.request('POST', '/api/auth/verify', {
            'email': 'reuse@example.com', 'code': code})
        self.assertEqual(status, 400)
        self.assertIn('tapylmady', data['error'])

    def test_expired_code_is_rejected(self):
        status, res = self.server.request('POST', '/api/auth', {
            'identifier': 'expired@example.com', 'password': 'Parol12345'})
        self.server.sql('UPDATE email_codes SET expires = ? WHERE email = ?',
                        (1, 'expired@example.com'))
        status, data = self.server.request('POST', '/api/auth/verify', {
            'email': 'expired@example.com', 'code': res['devCode']})
        self.assertEqual(status, 400)
        self.assertIn('gutardy', data['error'])

    def test_code_attempt_limit(self):
        status, res = self.server.request('POST', '/api/auth', {
            'identifier': 'attempts@example.com', 'password': 'Parol12345'})
        for _ in range(5):
            self.server.request('POST', '/api/auth/verify',
                                {'email': 'attempts@example.com', 'code': '111111'})
        status, data = self.server.request('POST', '/api/auth/verify', {
            'email': 'attempts@example.com', 'code': res['devCode']})
        self.assertEqual(status, 429)


    # ---------- parol hash-lary ----------
    def test_password_hash_format_and_legacy_login(self):
        """Köne (prefixsiz, 120000) hash bilen hasap girip bilýär we hash täzelenýär."""
        salt = 'legacysalt'
        legacy = hashlib.pbkdf2_hmac('sha256', b'kotu1', salt.encode(), 120000).hex()
        self.server.sql(
            "INSERT INTO users(email, name, role, salt, hash, created, code, perms) "
            "VALUES (?, ?, 'student', ?, ?, ?, ?, '{}')",
            ('legacy@example.com', 'Legacy', salt, legacy, 1700000000000, '2999000001'))
        token, user = self.server.login('legacy@example.com', password='kotu1')
        self.assertEqual(user['email'], 'legacy@example.com')
        row = self.server.sql("SELECT salt, hash FROM users WHERE email = 'legacy@example.com'",
                              fetch=True)[0]
        self.assertTrue(row['hash'].startswith('pbkdf2_sha256$'),
                        'köne hash açarsyz täzelenmedi: %r' % row['hash'][:24])
        self.server.login('legacy@example.com', password='kotu1')

    # ---------- sessiýalar ----------
    def test_expired_session_is_rejected(self):
        token, user = self.server.login('session-exp@example.com')
        self.server.sql('UPDATE sessions SET expires = ? WHERE user_id = ?', (1, user['id']))
        status, _ = self.server.request('GET', '/api/me', token=token)
        self.assertEqual(status, 401, 'möhleti geçen sessiýa işleýär')

    def test_session_has_expiry(self):
        token, user = self.server.login('session-ttl@example.com')
        row = self.server.sql('SELECT created, expires FROM sessions WHERE user_id = ?',
                              (user['id'],), fetch=True)[0]
        self.assertIsNotNone(row['expires'])
        self.assertGreater(row['expires'], row['created'])

    def test_role_change_takes_effect_immediately(self):
        """Rol üýtgände hukuklar derhal üýtgeýär; sessiýa deslapky ýagdaýda galýar."""
        owner_token, _owner = self.server.login('boss@example.com')
        token, user = self.server.login('role-change@example.com')
        self.server.ok('POST', '/api/admin/role',
                       {'id': user['id'], 'role': 'teacher'}, token=owner_token)
        me = self.server.ok('GET', '/api/me', token=token)
        self.assertEqual(me['user']['role'], 'teacher')

    def test_role_change_revokes_sessions_when_enabled(self):
        """BILIM_REVOKE_SESSIONS_ON_ROLE=1 bolsa köne sessiýalar ýatyrylýar."""
        srv = TestServer(BILIM_REVOKE_SESSIONS_ON_ROLE='1')
        try:
            owner, _ = srv.login('boss@example.com')
            token, user = srv.login('revoke@example.com')
            srv.ok('POST', '/api/admin/role', {'id': user['id'], 'role': 'teacher'}, token=owner)
            status, _ = srv.request('GET', '/api/me', token=token)
            self.assertEqual(status, 401, 'rol üýtgände köne sessiýa ýatyrylmaly')
        finally:
            srv.stop()


if __name__ == '__main__':
    unittest.main()
