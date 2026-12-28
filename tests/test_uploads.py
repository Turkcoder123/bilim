"""Ýükleme: MIME/magic barlagy, base64, ululyk, kwota we rugsat."""
import base64
import json
import os
import threading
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

    def _cleanup_upload(self, fname):
        self.server.sql('DELETE FROM uploads WHERE fname = ?', (fname,))
        try:
            os.remove(os.path.join(self.server.upload_dir, fname))
        except FileNotFoundError:
            pass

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

    def test_uploaded_media_requires_owner_or_referenced_content(self):
        url = 'data:image/png;base64,' + base64.b64encode(PNG_1PX).decode()
        status, result = self.upload(url)
        self.assertEqual(status, 200, result)
        fname = result['url'].split('/', 1)[1]
        self.addCleanup(self._cleanup_upload, fname)

        status, _ = self.server.request('GET', '/uploads/' + fname)
        self.assertEqual(status, 401)

        cookie = {'Cookie': 'bilim_media_token=' + self.token}
        status, body = self.server.request('GET', '/uploads/' + fname, headers=cookie)
        self.assertEqual(status, 200)
        self.assertEqual(body, PNG_1PX)

        status, partial = self.server.request(
            'GET', '/uploads/' + fname,
            headers={**cookie, 'Range': 'bytes=0-3'},
        )
        self.assertEqual(status, 206)
        self.assertEqual(partial, PNG_1PX[:4])
        self.assertEqual(self.server.last_headers.get('Content-Range'), 'bytes 0-3/%d' % len(PNG_1PX))

        other, _ = self.server.login('other-media@example.com')
        other_cookie = {'Cookie': 'bilim_media_token=' + other}
        status, _ = self.server.request('GET', '/uploads/' + fname, headers=other_cookie)
        self.assertEqual(status, 404)

        self.server.sql(
            'INSERT INTO content(kind, key, title, data, sort, created, updated) '
            'VALUES (?, ?, ?, ?, ?, ?, ?)',
            ('course', 'media-test', 'Media test',
             json.dumps({'cover': 'uploads/' + fname}), 0, 1, 1),
        )
        status, body = self.server.request('GET', '/uploads/' + fname, headers=other_cookie)
        self.assertEqual(status, 200)
        self.assertEqual(body, PNG_1PX)

    def test_exam_media_requires_an_exam_attempt_for_students(self):
        url = 'data:image/png;base64,' + base64.b64encode(PNG_1PX).decode()
        status, result = self.upload(url)
        self.assertEqual(status, 200, result)
        fname = result['url'].split('/', 1)[1]
        self.addCleanup(self._cleanup_upload, fname)
        student, _ = self.server.login('exam-media-student@example.com')
        cookie = {'Cookie': 'bilim_media_token=' + student}

        exam_data = {'id': 'restricted-exam-media', 'title': 'Restricted exam',
                     'questions': [{'q': 'Question', 'image': 'uploads/' + fname}]}
        self.server.sql(
            'INSERT INTO content(kind, key, title, data, sort, created, updated) '
            'VALUES (?, ?, ?, ?, ?, ?, ?)',
            ('exam', 'restricted-exam-media', 'Restricted exam',
             json.dumps(exam_data), 0, 1, 1),
        )
        status, _ = self.server.request('GET', '/uploads/' + fname, headers=cookie)
        self.assertEqual(status, 404)

        self.server.sql(
            'INSERT INTO exam_attempts(user_id, exam_key, started, ends, status) '
            'VALUES ((SELECT id FROM users WHERE email = ?), ?, ?, ?, ?)',
            ('exam-media-student@example.com', 'restricted-exam-media', 1, 9999999999999, 'open'),
        )
        status, body = self.server.request('GET', '/uploads/' + fname, headers=cookie)
        self.assertEqual(status, 200)
        self.assertEqual(body, PNG_1PX)

    def test_login_sets_scoped_http_only_media_cookie(self):
        self.server.login('media-cookie@example.com')
        header = self.server.last_headers.get('Set-Cookie', '')
        self.assertIn('bilim_media_token=', header)
        self.assertIn('Path=/uploads/', header)
        self.assertIn('HttpOnly', header)
        self.assertIn('SameSite=Lax', header)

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

    def test_parallel_uploads_respect_quota(self):
        """Bir wagtda gelen ýüklemeler kwotadan geçip bilmeýär (ätiýaçlyk atomik)."""
        self.server.sql('DELETE FROM uploads')
        one_mb = png_of_size(1024 * 1024)
        url = 'data:image/png;base64,' + base64.b64encode(one_mb).decode()
        results = []
        lock = threading.Lock()
        barrier = threading.Barrier(6)

        def worker():
            barrier.wait()
            status, _data = self.upload(url)
            with lock:
                results.append(status)

        threads = [threading.Thread(target=worker) for _ in range(6)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(results.count(200), 2, 'kwotadan geçildi: %r' % results)
        used = self.server.sql('SELECT COALESCE(SUM(size), 0) AS n FROM uploads',
                               fetch=True)[0]['n']
        self.assertLessEqual(used, 2 * 1024 * 1024)
        self.server.sql('DELETE FROM uploads')

    def test_failed_write_rolls_back_reservation(self):
        """Faýl ýazylmasa ätiýaçlyk hem yzyna alynýar, ýarym faýl galmaýar."""
        self.server.sql('DELETE FROM uploads')
        url = 'data:image/png;base64,' + base64.b64encode(PNG_1PX).decode()
        os.chmod(self.server.upload_dir, 0o500)
        try:
            status, data = self.upload(url)
        finally:
            os.chmod(self.server.upload_dir, 0o700)
        self.assertEqual(status, 500, data)
        rows = self.server.sql('SELECT COUNT(*) AS n FROM uploads', fetch=True)[0]['n']
        self.assertEqual(rows, 0, 'kwota ätiýaçlygy yzyna alynmady')
        leftovers = [f for f in os.listdir(self.server.upload_dir) if not f.startswith('.')]
        self.assertEqual(leftovers, [], 'ýarym ýazylan faýl galdy')


if __name__ == '__main__':
    unittest.main()
