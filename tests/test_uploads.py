"""Ýükleme: MIME/magic barlagy, base64, ululyk, kwota we rugsat."""
import base64
import os
import unittest

from _support import TestServer

PNG_1PX = base64.b64decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')


def png_of_size(n):
    """Başy PNG, galany doldurma (magic barlagy üçin ýeterlik)."""
    return PNG_1PX + b'\x00' * max(0, n - len(PNG_1PX))


class UploadTest(unittest.TestCase):
    server = None
    token = None

    @classmethod
    def setUpClass(cls):
        cls.server = TestServer(BILIM_UPLOAD_QUOTA_MB='2')
        cls.token, _ = cls.server.login('upload@example.com')

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def upload(self, data_url=None, mime='image/png', name='a.png', token=None):
        body = {'name': name, 'type': mime}
        if data_url is not None:
            body['data'] = data_url
        tok = self.token if token is None else token
        return self.server.request('POST', '/api/upload', body, token=tok)

    def test_valid_png_upload(self):
        url = 'data:image/png;base64,' + base64.b64encode(PNG_1PX).decode()
        status, data = self.upload(url)
        self.assertEqual(status, 200, data)
        self.assertTrue(data['url'].startswith('uploads/'))
        fname = data['url'].split('/', 1)[1]
        self.assertTrue(os.path.exists(os.path.join(self.server.upload_dir, fname)))
        row = self.server.sql('SELECT user_id, size, mime FROM uploads WHERE fname = ?',
                              (fname,), fetch=True)[0]
        self.assertEqual(row['size'], len(PNG_1PX))
        self.assertEqual(row['mime'], 'image/png')

    def test_unauthenticated_upload_is_rejected(self):
        url = 'data:image/png;base64,' + base64.b64encode(PNG_1PX).decode()
        status, _ = self.upload(url, token='')
        self.assertEqual(status, 401)

    def test_disallowed_mime(self):
        url = 'data:text/html;base64,' + base64.b64encode(b'<script>alert(1)</script>').decode()
        status, data = self.upload(url, mime='text/html')
        self.assertEqual(status, 415, data)

    def test_magic_bytes_are_checked(self):
        # MIME PNG, mazmun bolsa JPEG
        url = 'data:image/png;base64,' + base64.b64encode(b'\xff\xd8\xff' + b'0' * 100).decode()
        status, data = self.upload(url, mime='image/png')
        self.assertEqual(status, 415, data)

    def test_malformed_base64_and_data_url(self):
        status, _ = self.upload('data:image/png;base64,!!!not-base64!!!')
        self.assertEqual(status, 400)
        status, _ = self.upload('data:image/png;notbase64,abcd')
        self.assertEqual(status, 400)
        status, _ = self.upload('YWJj')  # data URL däl, base64 bolsa-da mime barlagy öňde
        self.assertIn(status, (400, 415))
        status, _ = self.upload('')
        self.assertEqual(status, 400)

    def test_oversized_file_is_rejected(self):
        big = png_of_size(3 * 1024 * 1024 + 2048)
        url = 'data:image/png;base64,' + base64.b64encode(big).decode()
        status, data = self.upload(url)
        self.assertIn(status, (413,), data)

    def test_quota_is_enforced(self):
        # Kwota 2 MB: her faýl 1 MB -> 3-nji faýl 413
        one_mb = png_of_size(1024 * 1024)
        url = 'data:image/png;base64,' + base64.b64encode(one_mb).decode()
        self.assertEqual(self.upload(url)[0], 200)
        self.assertEqual(self.upload(url)[0], 200)
        status, data = self.upload(url)
        self.assertEqual(status, 413, data)
        self.assertIn('çägi', data['error'])
        self.server.sql('DELETE FROM uploads')   # beýleki synaglara päsgel bermezlik üçin


if __name__ == '__main__':
    unittest.main()
