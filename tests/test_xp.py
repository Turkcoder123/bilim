"""XP bitewiligi (P0): XP diňe serwer taraply tassyk edilen hadysadan berilýär.

Müşderi ösüş dokumanyna (`/api/data`) näme ýazsa-da XP köpelmeýär; XP diňe
`/api/progress/start` + `/api/progress/complete` arkaly, serweriň barlan
maglumatlary bilen ýazylýar.
"""
import json
import time
import unittest

from _support import TestServer


class XpTest(unittest.TestCase):
    server = None

    @classmethod
    def setUpClass(cls):
        cls.server = TestServer(BILIM_XP_MODULE_MIN_SEC='0', BILIM_XP_VIDEO_MIN_SEC='1',
                                BILIM_XP_GAME_MIN_SEC='1')
        row = cls.server.sql("SELECT data FROM content WHERE kind = 'course' ORDER BY id LIMIT 1",
                             fetch=True)[0]
        cls.course = json.loads(row['data'])
        cls.course_id = cls.course['id']
        cls.teacher = (cls.course.get('teachers') or ['Mugallym'])[0]
        cls.book = cls.server.sql("SELECT title FROM content WHERE kind = 'book' ORDER BY id LIMIT 1",
                                  fetch=True)[0]['title']
        cls.event = cls.server.sql("SELECT title FROM content WHERE kind = 'event' ORDER BY id LIMIT 1",
                                   fetch=True)[0]['title']

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    # ---------- kömekçiler ----------
    def xp(self, token):
        return self.server.ok('GET', '/api/me', token=token)['data']['xp']

    def enroll(self, token):
        me = self.server.ok('GET', '/api/data', token=token)
        self.server.ok('PUT', '/api/data', {'rev': me['rev'], 'enroll': {
            self.course_id: {'teacher': self.teacher, 'clsId': 'c-a'}}}, token=token)

    def start(self, token, kind, ref=''):
        return self.server.request('POST', '/api/progress/start',
                                   {'kind': kind, 'id': ref}, token=token)

    def complete(self, token, body):
        return self.server.request('POST', '/api/progress/complete', body, token=token)

    # ---------- P0: galp maglumatdan XP ýok ----------
    def test_fabricated_progress_awards_no_xp(self):
        token, _ = self.server.login('xp-fake@example.com')
        self.enroll(token)
        base = self.xp(token)              # 5 (ýazylma)
        me = self.server.ok('GET', '/api/data', token=token)
        body = {
            'rev': me['rev'],
            'courses': {self.course_id: [0, 1, 2, 3, 4]},
            'collection': [self.book, 'Uýdyma kitap'],
            'rooms': ['General Chat', 'Ýok otag'],
            'events': [self.event, 'Ýok çäre'],
            'video': {'l1': {'done': True, 'at': 1}, 'l2': {'done': True, 'at': 1}},
            'memory': {'best': 12},
            'math': {'best': 10},
        }
        self.server.ok('PUT', '/api/data', body, token=token)
        self.assertEqual(self.xp(token), base, 'ösüş dokumanyndan XP berildi')
        events = self.server.ok('GET', '/api/xp/history', token=token)['events']
        kinds = {e['kind'] for e in events}
        self.assertEqual(kinds, {'enroll'}, 'galp hadysalar XP ýazdy: %r' % kinds)

    def test_complete_requires_session_for_time_based_events(self):
        token, _ = self.server.login('xp-nosid@example.com')
        self.enroll(token)
        base = self.xp(token)
        for body in ({'kind': 'module', 'id': self.course_id, 'index': 0},
                     {'kind': 'video', 'id': 'l1', 'watched': 5},
                     {'kind': 'memory', 'moves': 10},
                     {'kind': 'math', 'score': 2}):
            status, data = self.complete(token, body)
            self.assertEqual(status, 400, (body, data))
        self.assertEqual(self.xp(token), base)

    def test_foreign_session_is_rejected(self):
        t1, _ = self.server.login('xp-owner@example.com')
        t2, _ = self.server.login('xp-other@example.com')
        self.enroll(t1)
        self.enroll(t2)
        sid = self.start(t1, 'course', self.course_id)[1]['sid']
        status, data = self.complete(t2, {'kind': 'module', 'id': self.course_id, 'index': 0,
                                          'sid': sid})
        self.assertEqual(status, 400, data)
        self.assertEqual(self.xp(t2), 5)

    # ---------- modul ----------
    def test_module_requires_enrollment_and_valid_index(self):
        token, _ = self.server.login('xp-module@example.com')
        self.assertEqual(self.xp(token), 0)
        sid = self.start(token, 'course', self.course_id)[1]['sid']
        status, data = self.complete(token, {'kind': 'module', 'id': self.course_id,
                                             'index': 0, 'sid': sid})
        self.assertEqual(status, 403, data)
        self.enroll(token)
        base = self.xp(token)
        status, data = self.complete(token, {'kind': 'module', 'id': self.course_id,
                                             'index': 49, 'sid': sid})
        self.assertEqual(status, 400, data)
        status, data = self.complete(token, {'kind': 'module', 'id': 'ýok-kurs', 'index': 0,
                                             'sid': sid})
        self.assertEqual(status, 404, data)
        self.server.sql('UPDATE progress_sessions SET started = started - 20000 WHERE sid = ?', (sid,))
        first = self.complete(token, {'kind': 'module', 'id': self.course_id, 'index': 0, 'sid': sid})
        self.assertEqual(first[0], 200)
        self.assertEqual(first[1]['awarded'], 15)
        second = self.complete(token, {'kind': 'module', 'id': self.course_id, 'index': 0, 'sid': sid})
        self.assertEqual(second[1]['awarded'], 0)
        self.assertEqual(self.xp(token), base + 15)

    def test_module_session_must_match_course(self):
        token, _ = self.server.login('xp-mismatch@example.com')
        self.enroll(token)
        other = self.server.sql(
            "SELECT data FROM content WHERE kind = 'course' ORDER BY id LIMIT 1 OFFSET 1",
            fetch=True)[0]
        other_id = json.loads(other['data'])['id']
        sid_other = self.start(token, 'course', other_id)[1]['sid']
        status, data = self.complete(token, {'kind': 'module', 'id': self.course_id, 'index': 0,
                                             'sid': sid_other})
        self.assertEqual(status, 400, data)

    # ---------- wideo ----------
    def test_video_requires_elapsed_time_and_plausible_watch_time(self):
        token, _ = self.server.login('xp-video@example.com')
        sid = self.start(token, 'lesson', 'l1')[1]['sid']
        status, data = self.complete(token, {'kind': 'video', 'id': 'l1', 'watched': 5, 'sid': sid})
        self.assertEqual(status, 429, data)
        time.sleep(1.2)
        status, data = self.complete(token, {'kind': 'video', 'id': 'l1', 'watched': 99, 'sid': sid})
        self.assertEqual(status, 400, data)
        status, data = self.complete(token, {'kind': 'video', 'id': 'l1', 'watched': 0, 'sid': sid})
        self.assertEqual(status, 400, data)
        status, data = self.complete(token, {'kind': 'video', 'id': 'l1', 'watched': 1, 'sid': sid})
        self.assertEqual(status, 200, data)
        self.assertEqual(data['awarded'], 25)
        sid2 = self.start(token, 'lesson', 'l1')[1]['sid']
        time.sleep(1.2)
        again = self.complete(token, {'kind': 'video', 'id': 'l1', 'watched': 1, 'sid': sid2})
        self.assertEqual(again[1]['awarded'], 0)
        status, data = self.complete(token, {'kind': 'video', 'id': 'ýok-sapak', 'watched': 2})
        self.assertEqual(status, 404, data)

    # ---------- kitap / otag / çäre ----------
    def test_content_based_events(self):
        token, _ = self.server.login('xp-content@example.com')
        self.assertEqual(self.complete(token, {'kind': 'collect', 'id': 'Uýdyma kitap'})[0], 404)
        r = self.complete(token, {'kind': 'collect', 'id': self.book})
        self.assertEqual(r[0], 200, r)
        self.assertEqual(r[1]['awarded'], 10)
        self.assertEqual(self.complete(token, {'kind': 'collect', 'id': self.book})[1]['awarded'], 0)
        r = self.complete(token, {'kind': 'room', 'id': 'General Chat'})
        self.assertEqual(r[1]['awarded'], 5)
        self.assertEqual(self.complete(token, {'kind': 'room', 'id': 'Ýok otag'})[0], 404)
        r = self.complete(token, {'kind': 'event', 'id': self.event})
        self.assertEqual(r[1]['awarded'], 10)
        self.assertEqual(self.complete(token, {'kind': 'event', 'id': 'Ýok çäre'})[0], 404)
        self.assertEqual(self.xp(token), 25)

    # ---------- oýunlar ----------
    def test_games_require_session_time_and_bounded_score(self):
        token, _ = self.server.login('xp-games@example.com')

        def solve_memory(started):
            by_key = {}
            for card in started['challenge']['cards']:
                by_key.setdefault(card['key'], []).append(card['id'])
            return [card_id for pair in by_key.values() for card_id in pair]

        started = self.start(token, 'memory')[1]
        sid = started['sid']
        flips = solve_memory(started)
        status, data = self.complete(token, {'kind': 'memory', 'flips': flips, 'sid': sid})
        self.assertEqual(status, 429, data)
        time.sleep(1.2)
        status, data = self.complete(token, {'kind': 'memory', 'flips': flips, 'sid': sid})
        self.assertEqual(status, 200, data)
        self.assertEqual(data['awarded'], 30)
        # Ikinji gezek -> XP ýok (bir gezeklik hadysa)
        started = self.start(token, 'memory')[1]
        time.sleep(1.2)
        self.assertEqual(self.complete(token, {
            'kind': 'memory', 'flips': solve_memory(started), 'sid': started['sid']
        })[1]['awarded'], 0)

        status, started = self.start(token, 'math')
        self.assertEqual(status, 200, started)
        msid = started['sid']
        questions = started['challenge']
        # A client score is ignored; the server requires ten individual answers.
        status, data = self.complete(token, {'kind': 'math', 'score': 999, 'sid': msid})
        self.assertEqual(status, 400, data)

        answers = []
        for index, q in enumerate(questions):
            correct = q['a'] + q['b'] if q['op'] == '+' else q['a'] - q['b'] if q['op'] == '-' else q['a'] * q['b']
            answers.append(correct if index < 2 else next(v for v in q['options'] if v != correct))
        # The 12-second minimum is checked by the server, not by client score.
        status, data = self.complete(token, {'kind': 'math', 'answers': answers, 'sid': msid})
        self.assertEqual(status, 429, data)
        self.server.sql('UPDATE progress_sessions SET started = started - 13000 WHERE sid = ?', (msid,))
        status, data = self.complete(token, {'kind': 'math', 'answers': answers, 'sid': msid})
        self.assertEqual(status, 200, data)
        self.assertEqual(data['awarded'], 10)      # 2 × 5 XP
        self.assertEqual(self.xp(token), 40)

    def test_unknown_kind_is_rejected(self):
        token, _ = self.server.login('xp-kind@example.com')
        self.assertEqual(self.complete(token, {'kind': 'xp', 'amount': 500})[0], 400)
        self.assertEqual(self.complete(token, {'kind': 'admin', 'id': 'x'})[0], 400)
        self.assertEqual(self.start(token, 'xp', 'x')[0], 400)
        self.assertEqual(self.xp(token), 0)


if __name__ == '__main__':
    unittest.main()

