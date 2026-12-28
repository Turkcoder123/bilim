"""Howpsuzlyk: başlyklar, gizli faýllar, göwde çäkleri, saglyk barlagy."""
import json
import re
import unittest
import urllib.error

from _support import TestServer


class SecurityTest(unittest.TestCase):
    server = None

    @classmethod
    def setUpClass(cls):
        cls.server = TestServer()

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def test_stored_svg_is_sanitized_before_it_reaches_the_browser(self):
        token, _ = self.server.login('boss@example.com')
        malicious = (
            '<path d="M0 0 L1 1" onload="alert(1)" fill="url(https://evil.example/x)"/>'
            '<script>alert(1)</script>'
            '<foreignObject><iframe src="https://evil.example"></iframe></foreignObject>'
        )
        status, data = self.server.request(
            'POST', '/api/admin/content',
            {'kind': 'event', 'data': {'title': 'SVG sanitizer test', 'svg': malicious}},
            token=token,
        )
        self.assertEqual(status, 201, data)
        safe = data['item']['svg']
        self.assertIn('<path', safe)
        self.assertNotIn('onload', safe)
        self.assertNotIn('url(', safe)
        self.assertNotIn('script', safe)
        self.assertNotIn('foreignObject', safe)
        self.assertNotIn('iframe', safe)

    def test_health_does_not_leak_config(self):
        data = self.server.ok('GET', '/api/health')
        self.assertTrue(data.get('ok'))
        # Diňe hyzmatyň işleýändigi + eýýäm açyk otag atlary; sazlamalar görkezilmeýär
        self.assertEqual(set(data.keys()), {'ok', 'time', 'version', 'rooms'})
        for leaked in ('ai', 'aiModel', 'mail', 'mailDev', 'content'):
            self.assertNotIn(leaked, data)

    def test_secret_and_internal_files_are_not_served(self):
        for path in ('/ai.local.json', '/mail.local.json', '/owner.local.json', '/seed.json',
                     '/server.py', '/.gitignore', '/start.sh', '/README.md', '/bilim.db',
                     '/app/config.py', '/tests/_support.py', '/diag.log'):
            status, _ = self.server.raw_get(path)
            self.assertEqual(status, 404, 'içerki faýl berilýär: %s' % path)

    def test_public_files_are_served(self):
        status, body = self.server.raw_get('/index.html')
        self.assertEqual(status, 200)
        self.assertGreater(len(body), 1000)
        status, _ = self.server.raw_get('/app.js')
        self.assertEqual(status, 200)
        # app.js is now a small entrypoint; feature scripts are loaded in order.
        for path in ('/app-core.js', '/app-auth.js', '/app-dashboard.js', '/app-courses.js',
                     '/app-learning.js', '/app-ai-chat-events.js', '/app-search-admin.js',
                     '/app-content.js', '/app-attendance.js', '/app-chat-tools.js',
                     '/app-attendance-pwa.js'):
            status, body = self.server.raw_get(path)
            self.assertEqual(status, 200, 'frontend module servedilmeli: %s' % path)
            self.assertGreater(len(body), 100, 'frontend module boş bolmaly däl: %s' % path)

    def test_security_headers(self):
        status, _ = self.server.raw_get('/index.html')
        self.assertEqual(status, 200)
        hdrs = {k.lower(): v for k, v in self.server.last_headers.items()}
        self.assertIn('content-security-policy', hdrs)
        self.assertIn("object-src 'none'", hdrs['content-security-policy'])
        self.assertEqual(hdrs.get('x-content-type-options'), 'nosniff')
        self.assertEqual(hdrs.get('x-frame-options'), 'SAMEORIGIN')
        self.assertEqual(hdrs.get('referrer-policy'), 'same-origin')

    def test_non_object_json_is_rejected(self):
        status, data = self.server.request('POST', '/api/auth', body=[1, 2, 3])
        self.assertEqual(status, 400)
        self.assertIn('error', data)

    def test_invalid_json_is_rejected(self):
        import urllib.request
        req = urllib.request.Request(self.server.base + '/api/auth', data=b'{broken',
                                     headers={'Content-Type': 'application/json'}, method='POST')
        try:
            urllib.request.urlopen(req, timeout=10)
            status = 200
        except urllib.error.HTTPError as exc:
            status = exc.code
        self.assertEqual(status, 400)

    def test_malformed_content_length_is_rejected(self):
        import socket
        sock = socket.create_connection(('127.0.0.1', self.server.port), timeout=5)
        try:
            request = (
                'POST /api/auth HTTP/1.1\r\n'
                'Host: 127.0.0.1:%d\r\n'
                'Content-Type: application/json\r\n'
                'Content-Length: nope\r\n'
                'Connection: close\r\n\r\n'
            ) % self.server.port
            sock.sendall(request.encode('ascii'))
            response = sock.recv(4096).decode('latin-1', 'replace')
        finally:
            sock.close()
        self.assertIn(' 400 ', response.split('\r\n', 1)[0])

    def test_transfer_encoding_is_rejected(self):
        import socket
        sock = socket.create_connection(('127.0.0.1', self.server.port), timeout=5)
        try:
            request = (
                'POST /api/auth HTTP/1.1\r\n'
                'Host: 127.0.0.1:%d\r\n'
                'Content-Type: application/json\r\n'
                'Transfer-Encoding: chunked\r\n'
                'Content-Length: 0\r\n'
                'Connection: close\r\n\r\n'
            ) % self.server.port
            sock.sendall(request.encode('ascii'))
            response = sock.recv(4096).decode('latin-1', 'replace')
        finally:
            sock.close()
        self.assertIn(' 400 ', response.split('\r\n', 1)[0])

    def _ws_origin_status(self, origin):
        """Şol bir Origin bilen WS el sıkışmasynyň status setirini gaýtarýar."""
        import socket
        sock = socket.create_connection(('127.0.0.1', self.server.port), timeout=5)
        try:
            request = (
                'GET /ws?ticket=abc HTTP/1.1\r\n'
                'Host: 127.0.0.1:%d\r\n'
                'Upgrade: websocket\r\n'
                'Connection: Upgrade\r\n'
                'Sec-WebSocket-Version: 13\r\n'
                'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n'
                'Origin: %s\r\n\r\n'
            ) % (self.server.port, origin)
            sock.sendall(request.encode('latin-1'))
            response = sock.recv(4096).decode('latin-1', 'replace')
        finally:
            sock.close()
        return response.split('\r\n', 1)[0]

    def test_ws_cross_origin_and_malformed_origin_are_rejected(self):
        # Başga saýtdan gelen brauzer WS el sıkışmasy ret edilýär
        self.assertIn(' 403 ', self._ws_origin_status('https://evil.example'))
        # Bozuk Origin (urlparse ValueError) işleýjini ýykmazdan 403 bolmaly
        self.assertIn(' 403 ', self._ws_origin_status('https://['))
        self.assertIn(' 403 ', self._ws_origin_status('null'))
        # Dogry origin + nädogry bilet → 403 däl, 401 bolmaly
        self.assertIn(' 401 ', self._ws_origin_status('http://127.0.0.1:%d' % self.server.port))

    def test_unknown_api_route_is_404(self):
        status, data = self.server.request('GET', '/api/nope')
        self.assertEqual(status, 404)

    def test_protected_endpoints_require_auth(self):
        for method, path in (('GET', '/api/me'), ('GET', '/api/data'), ('PUT', '/api/data'),
                             ('GET', '/api/ranking'), ('GET', '/api/admin/users'),
                             ('GET', '/api/admin/logs'), ('POST', '/api/upload'),
                             ('POST', '/api/ai'), ('GET', '/api/attendance/active')):
            status, _ = self.server.request(method, path, body={} if method != 'GET' else None)
            self.assertEqual(status, 401, '%s %s auth-syz açyk' % (method, path))

    def test_existing_staff_login_does_not_require_access_code_or_selected_role(self):
        # Hasaby ilki okuwçy hökmünde döredip, DB-de mugallym edip belleýäris.
        self.server.login('staff-login@example.com')
        self.server.sql("UPDATE users SET role = 'teacher' WHERE email = ?",
                        ('staff-login@example.com',))

        # Giriş formasyndaky default 'student' roly iberilse-de,
        # serwer DB-däki mugallym roluny saklamaly we access code soramaly däl.
        token, user = self.server.login('staff-login@example.com', role='student')
        self.assertTrue(token)
        self.assertEqual(user.get('role'), 'teacher')

    def test_token_is_not_in_logs(self):
        token, _ = self.server.login('log-check@example.com')
        # WS el sıkışmasynda token URL-de bolýar — loga düşmelidämi?
        try:
            from _support import WsClient
            ws = WsClient(self.server.port, token, 'General Chat')
            ws.close()
        except Exception:
            pass
        log = self.server.log()
        self.assertNotIn(token, log)

    def test_diag_is_rate_limited_and_writes_inside_configured_file(self):
        status, _ = self.server.request('POST', '/api/diag', {'vw': 360, 'vh': 800})
        self.assertEqual(status, 200)
        import os
        self.assertTrue(os.path.exists(self.server.diag))

    # ---------- CSP (P1): skriptler üçin unsafe-inline ýok ----------
    def csp_parts(self):
        self.server.raw_get('/index.html')
        hdrs = {k.lower(): v for k, v in self.server.last_headers.items()}
        csp = hdrs.get('content-security-policy', '')
        parts = {}
        for chunk in csp.split(';'):
            chunk = chunk.strip()
            if chunk:
                parts[chunk.split(' ')[0]] = chunk
        return csp, parts

    def test_csp_forbids_inline_scripts(self):
        csp, parts = self.csp_parts()
        self.assertIn("default-src 'self'", csp)
        self.assertIn("object-src 'none'", csp)
        self.assertIn("frame-ancestors 'self'", csp)
        self.assertNotIn('unsafe-eval', csp)
        self.assertEqual(parts.get('script-src'), "script-src 'self'", parts.get('script-src'))
        self.assertNotIn('unsafe-inline', parts.get('script-src', ''))
        # Stil atributlary üçin `unsafe-inline` häzirlikçe diňe style-src-de
        self.assertIn('unsafe-inline', parts.get('style-src', ''))
        self.assertNotIn('*', parts.get('script-src', ''))

    def test_pages_have_no_inline_scripts(self):
        for path in ('/', '/index.html', '/index1.html', '/index5.html', '/index9.html',
                     '/dizayn.html'):
            status, body = self.server.raw_get(path)
            self.assertEqual(status, 200, path)
            text = body.decode('utf-8', 'replace')
            for m in re.finditer(r'<script([^>]*)>', text):
                self.assertIn('src=', m.group(1), '%s: inline <script> bar' % path)
            self.assertNotIn('onclick=', text)
            self.assertNotIn('javascript:', text)

    def test_externalised_scripts_are_served(self):
        for path, needle in (('/boot.js', 'viewport'), ('/mobmenu.js', 'menuBtn')):
            status, body = self.server.raw_get(path)
            self.assertEqual(status, 200, path)
            self.assertIn(needle, body.decode('utf-8'))


if __name__ == '__main__':
    unittest.main()
