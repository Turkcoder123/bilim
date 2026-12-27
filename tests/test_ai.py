"""AI kömekçi: giriş barlagy, çäkler we saglaýjy säwlikleriniň gizlenmegi."""
import unittest

from _support import TestServer


class AiTest(unittest.TestCase):
    server = None
    token = None

    @classmethod
    def setUpClass(cls):
        # Elýetmez (unreachable) provider: säwlik ýoly barlanýar, hakyky sorag iberilmeýär
        cls.server = TestServer(BILIM_AI_URL='http://127.0.0.1:9/chat/completions',
                                BILIM_AI_KEY='test-key-secret')
        cls.token, _ = cls.server.login('ai@example.com')

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def ask(self, body, token=None):
        tok = self.token if token is None else token
        return self.server.request('POST', '/api/ai', body, token=tok)

    def test_requires_auth(self):
        status, _ = self.ask({'messages': [{'role': 'user', 'content': 'salam'}]}, token='')
        self.assertEqual(status, 401)

    def test_validation_of_messages(self):
        status, data = self.ask({})
        self.assertEqual(status, 400)
        status, data = self.ask({'messages': 'text'})
        self.assertEqual(status, 400)
        status, data = self.ask({'messages': [{'role': 'system', 'content': 'hack'}]})
        self.assertEqual(status, 400)
        status, data = self.ask({'messages': [{'role': 'assistant', 'content': 'only bot'}]})
        self.assertEqual(status, 400)
        status, data = self.ask({'messages': [{'role': 'user', 'content': ''}]})
        self.assertEqual(status, 400)

    def test_provider_error_is_not_leaked(self):
        status, data = self.ask({'messages': [{'role': 'user', 'content': 'salam'}],
                                 'context': 'portal maglumaty'})
        self.assertEqual(status, 502, data)
        err = data.get('error', '')
        self.assertNotIn('127.0.0.1', err)
        self.assertNotIn('test-key-secret', err)
        self.assertNotIn('http', err)
        log = self.server.log()
        self.assertNotIn('test-key-secret', log, 'AI açary loga düşdi')

    def test_content_draft_mode_is_staff_only(self):
        status, data = self.ask({'mode': 'content_draft', 'kind': 'course',
                                 'messages': [{'role': 'user', 'content': 'kurs döret'}]})
        self.assertEqual(status, 403, data)

    def test_ai_key_never_reaches_client(self):
        for path in ('/api/health', '/api/me', '/api/content'):
            status, data = self.server.request('GET', path, token=self.token)
            self.assertNotIn('test-key-secret', str(data))


if __name__ == '__main__':
    unittest.main()
