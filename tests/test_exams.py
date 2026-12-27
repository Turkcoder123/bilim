"""Synaglar: dogry jogaplar serwerde, XP bir gezek, möhlet we eýelik barlagy."""
import json
import unittest

from _support import TestServer

EXAM_KEY = 'ex-en-basic'
EXAM_CODE = '4821'


class ExamTest(unittest.TestCase):
    server = None

    @classmethod
    def setUpClass(cls):
        cls.server = TestServer()
        row = cls.server.sql("SELECT data FROM content WHERE kind = 'exam' AND key = ?",
                             (EXAM_KEY,), fetch=True)[0]
        cls.exam = json.loads(row['data'])
        cls.bank = {q['q']: q for q in cls.exam['questions']}

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def start(self, token, code=EXAM_CODE):
        return self.server.request('POST', '/api/exams/%s/start' % EXAM_KEY,
                                   {'id': EXAM_KEY, 'code': code}, token=token)

    def correct_option(self, question):
        """Tötel (shuffled) soragdan dogry jogabyň indeksini tapýar."""
        src = self.bank[question['q']]
        right_text = src['options'][src['correct']]
        return question['options'].index(right_text)

    def test_start_requires_correct_code(self):
        token, _ = self.server.login('exam-code@example.com')
        status, data = self.start(token, code='0000')
        self.assertEqual(status, 403)
        status, data = self.start(token)
        self.assertEqual(status, 200, data)

    def test_questions_never_include_answers(self):
        token, _ = self.server.login('exam-leak@example.com')
        status, res = self.start(token)
        self.assertEqual(status, 200)
        self.assertTrue(res['questions'])
        for q in res['questions']:
            self.assertEqual(set(q.keys()), {'i', 'q', 'options'})
            self.assertNotIn('correct', q)

    def test_answer_and_finish_flow_with_xp_once(self):
        token, _ = self.server.login('exam-flow@example.com')
        status, res = self.start(token)
        attempt = res['attemptId']
        questions = res['questions']
        for idx, q in enumerate(questions):
            mine = self.correct_option(q) if idx == 0 else (self.correct_option(q) + 1) % len(q['options'])
            status, ans = self.server.request(
                'POST', '/api/exams/attempt/%d/answer' % attempt,
                {'index': q['i'], 'option': mine}, token=token)
            self.assertEqual(status, 200, ans)
            self.assertEqual(ans['correct'], idx == 0)
        status, dup = self.server.request('POST', '/api/exams/attempt/%d/answer' % attempt,
                                          {'index': 0, 'option': 0}, token=token)
        self.assertEqual(status, 409)
        fin = self.server.ok('POST', '/api/exams/attempt/%d/finish' % attempt, {}, token=token)
        self.assertEqual(fin['score'], 1)
        self.assertEqual(fin['total'], len(questions))
        self.assertEqual(fin['xp'], 10)
        xp_after = fin['xpTotal']
        again = self.server.ok('POST', '/api/exams/attempt/%d/finish' % attempt, {}, token=token)
        self.assertTrue(again.get('already'))
        self.assertEqual(again['xpTotal'], xp_after)
        self.assertEqual(self.server.ok('GET', '/api/me', token=token)['data']['xp'], xp_after)

    def test_cannot_touch_another_users_attempt(self):
        t1, _ = self.server.login('exam-a@example.com')
        t2, _ = self.server.login('exam-b@example.com')
        status, res = self.start(t1)
        attempt = res['attemptId']
        status, _ = self.server.request('POST', '/api/exams/attempt/%d/answer' % attempt,
                                        {'index': 0, 'option': 0}, token=t2)
        self.assertEqual(status, 404)
        status, _ = self.server.request('POST', '/api/exams/attempt/%d/finish' % attempt,
                                        {}, token=t2)
        self.assertEqual(status, 404)

    def test_invalid_question_index_and_option(self):
        token, _ = self.server.login('exam-bad@example.com')
        status, res = self.start(token)
        attempt = res['attemptId']
        status, _ = self.server.request('POST', '/api/exams/attempt/%d/answer' % attempt,
                                        {'index': 999, 'option': 0}, token=token)
        self.assertEqual(status, 400)
        status, _ = self.server.request('POST', '/api/exams/attempt/%d/answer' % attempt,
                                        {'index': 0, 'option': 99}, token=token)
        self.assertEqual(status, 400)


    def test_expired_attempt_is_rejected(self):
        token, user = self.server.login('exam-exp@example.com')
        status, res = self.start(token)
        attempt = res['attemptId']
        self.server.sql('UPDATE exam_attempts SET ends = ? WHERE id = ?', (1, attempt))
        status, data = self.server.request('POST', '/api/exams/attempt/%d/answer' % attempt,
                                           {'index': 0, 'option': 0}, token=token)
        self.assertEqual(status, 400)
        status, data = self.server.request('POST', '/api/exams/attempt/%d/finish' % attempt,
                                           {}, token=token)
        self.assertEqual(status, 400)
        row = self.server.sql('SELECT status, xp FROM exam_attempts WHERE id = ?',
                              (attempt,), fetch=True)[0]
        self.assertEqual(row['status'], 'expired')
        self.assertEqual(row['xp'], 0)
        self.assertEqual(self.server.ok('GET', '/api/me', token=token)['data']['xp'], 0)

    def test_new_attempt_abandons_previous_open_attempt(self):
        token, _ = self.server.login('exam-abandon@example.com')
        status, first = self.start(token)
        status, second = self.start(token)
        self.assertEqual(status, 200)
        status, data = self.server.request('POST', '/api/exams/attempt/%d/answer' % first['attemptId'],
                                           {'index': 0, 'option': 0}, token=token)
        self.assertEqual(status, 400)
        status, data = self.server.request('POST', '/api/exams/attempt/%d/finish' % first['attemptId'],
                                           {}, token=token)
        self.assertEqual(status, 400)

    def test_exam_results_cannot_be_forged_through_data(self):
        token, _ = self.server.login('exam-forge@example.com')
        me = self.server.ok('GET', '/api/me', token=token)
        self.server.ok('PUT', '/api/data', {
            'rev': me['data']['rev'],
            'exams': {EXAM_KEY: {'best': 10, 'last': 10, 'plays': 99}}}, token=token)
        data = self.server.ok('GET', '/api/me', token=token)['data']
        self.assertEqual(data['exams'], {})


if __name__ == '__main__':
    unittest.main()
