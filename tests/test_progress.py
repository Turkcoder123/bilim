"""Ösüş sinhronizasiýasy: XP bitewiligi, rev/409, ýazylma barlagy, bäsdeşlik."""
import datetime
import json
import threading
import unittest

from _support import TestServer


class ProgressTest(unittest.TestCase):
    server = None

    @classmethod
    def setUpClass(cls):
        cls.server = TestServer(BILIM_XP_GAME_MIN_SEC='0')
        row = cls.server.sql("SELECT key, data FROM content WHERE kind = 'course' ORDER BY id LIMIT 1",
                             fetch=True)[0]
        cls.course = json.loads(row['data'])
        cls.course_id = cls.course['id']
        cls.teacher = (cls.course.get('teachers') or ['Mugallym'])[0]

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def login(self, email):
        return self.server.login(email)

    def put_data(self, token, body):
        return self.server.request('PUT', '/api/data', body, token=token)

    # ---------- XP ----------
    def test_client_cannot_set_xp(self):
        token, _ = self.login('xp@example.com')
        me = self.server.ok('GET', '/api/me', token=token)
        status, res = self.put_data(token, {'xp': 99999, 'rev': me['data']['rev'],
                                            'courses': {}})
        self.assertEqual(status, 200)
        self.assertEqual(res['xp'], 0, 'müşderi XP goýup bildi: %r' % res)
        me = self.server.ok('GET', '/api/me', token=token)
        self.assertEqual(me['data']['xp'], 0)

    def test_xp_only_from_server_events(self):
        """XP diňe `/api/progress/complete` bilen berilýär; ösüş dokumany bermeýär."""
        token, _ = self.login('xp2@example.com')
        me = self.server.ok('GET', '/api/me', token=token)
        body = {'rev': me['data']['rev'],
                'enroll': {self.course_id: {'teacher': self.teacher, 'clsId': 'c-a'}},
                'courses': {self.course_id: [0, 1]}}
        res = self.server.ok('PUT', '/api/data', body, token=token)['xp']
        # Diňe ýazylma XP-si (5) — modullar üçin XP ýok
        self.assertEqual(res, 5, 'ösüş dokumanyndan XP berilýär: %r' % res)
        sid = self.server.ok('POST', '/api/progress/start',
                              {'kind': 'course', 'id': self.course_id}, token=token)['sid']
        self.server.sql('UPDATE progress_sessions SET started = started - 20000 WHERE sid = ?', (sid,))
        r = self.server.ok('POST', '/api/progress/complete',
                           {'kind': 'module', 'id': self.course_id, 'index': 0, 'sid': sid},
                           token=token)
        self.assertEqual(r['awarded'], 15)

        # A second session cannot be used to claim another module immediately.
        sid2 = self.server.ok('POST', '/api/progress/start',
                              {'kind': 'course', 'id': self.course_id}, token=token)['sid']
        self.server.sql('UPDATE progress_sessions SET started = started - 20000 WHERE sid = ?', (sid2,))
        status, data = self.server.request(
            'POST', '/api/progress/complete',
            {'kind': 'module', 'id': self.course_id, 'index': 1, 'sid': sid2}, token=token)
        self.assertEqual(status, 429, data)

        user_id = self.server.ok('GET', '/api/me', token=token)['user']['id']
        self.server.sql(
            "UPDATE xp_events SET created = created - 20000 "
            "WHERE user_id = ? AND kind = 'module' AND entity = ?",
            (user_id, self.course_id),
        )
        r = self.server.ok('POST', '/api/progress/complete',
                           {'kind': 'module', 'id': self.course_id, 'index': 1, 'sid': sid2},
                           token=token)
        self.assertEqual(r['awarded'], 15)
        # Gaýtadan ibermek XP goşmaýar
        r = self.server.ok('POST', '/api/progress/complete',
                           {'kind': 'module', 'id': self.course_id, 'index': 1, 'sid': sid2},
                           token=token)
        self.assertEqual(r['awarded'], 0)
        self.assertEqual(self.server.ok('GET', '/api/me', token=token)['data']['xp'], 5 + 30)

    def test_memory_requires_server_generated_matching_pairs(self):
        token, _ = self.login('memory-proof@example.com')
        started = self.server.ok('POST', '/api/progress/start', {'kind': 'memory'}, token=token)
        sid = started['sid']
        cards = started.get('challenge', {}).get('cards')
        self.assertEqual(len(cards), 8)
        self.assertTrue(all(set(card) == {'id', 'key'} for card in cards))
        self.assertEqual({key: [c['key'] for c in cards].count(key)
                          for key in ('star', 'bolt', 'leaf', 'globe')},
                         {'star': 2, 'bolt': 2, 'leaf': 2, 'globe': 2})
        self.server.sql('UPDATE progress_sessions SET started = started - 20000 WHERE sid = ?', (sid,))

        status, data = self.server.request(
            'POST', '/api/progress/complete', {'kind': 'memory', 'sid': sid, 'moves': 4}, token=token)
        self.assertEqual(status, 400, data)

        by_key = {}
        for card in cards:
            by_key.setdefault(card['key'], []).append(card['id'])
        valid_flips = [card_id for pair in by_key.values() for card_id in pair]
        invalid_flips = valid_flips[:]
        invalid_flips[1] = invalid_flips[0]
        status, data = self.server.request(
            'POST', '/api/progress/complete',
            {'kind': 'memory', 'sid': sid, 'flips': invalid_flips}, token=token)
        self.assertEqual(status, 400, data)

        result = self.server.ok(
            'POST', '/api/progress/complete',
            {'kind': 'memory', 'sid': sid, 'flips': valid_flips, 'moves': 999}, token=token)
        self.assertEqual(result['awarded'], 30)

    def test_memory_rejects_a_non_matching_or_reused_card_sequence(self):
        token, _ = self.login('memory-invalid@example.com')
        started = self.server.ok('POST', '/api/progress/start', {'kind': 'memory'}, token=token)
        sid = started['sid']
        cards = started['challenge']['cards']
        self.server.sql('UPDATE progress_sessions SET started = started - 20000 WHERE sid = ?', (sid,))
        first_pair = {}
        for card in cards:
            first_pair.setdefault(card['key'], []).append(card['id'])
        pairs = list(first_pair.values())
        flips = [pairs[0][0], pairs[1][0]]
        for pair in pairs[2:]:
            flips.extend(pair)
        status, data = self.server.request(
            'POST', '/api/progress/complete',
            {'kind': 'memory', 'sid': sid, 'flips': flips}, token=token)
        self.assertEqual(status, 400, data)

    def test_math_score_is_recomputed_from_server_challenge(self):
        token, _ = self.login('math-proof@example.com')
        started = self.server.ok('POST', '/api/progress/start', {'kind': 'math'}, token=token)
        sid = started['sid']
        self.server.sql('UPDATE progress_sessions SET started = started - 20000 WHERE sid = ?', (sid,))
        questions = started.get('challenge')
        self.assertEqual(len(questions), 10)
        self.assertTrue(all('answer' not in q for q in questions))

        # A forged score with incorrect submitted answers must not grant XP.
        wrong = []
        for q in questions:
            correct = q['a'] + q['b'] if q['op'] == '+' else q['a'] - q['b'] if q['op'] == '-' else q['a'] * q['b']
            wrong.append(next(option for option in q['options'] if option != correct))
        result = self.server.ok('POST', '/api/progress/complete',
                                {'kind': 'math', 'sid': sid, 'score': 20, 'answers': wrong},
                                token=token)
        self.assertEqual(result['awarded'], 0)
        self.assertEqual(result['xp'], 0)

    def test_correct_server_challenge_answers_award_expected_xp(self):
        token, _ = self.login('math-correct@example.com')
        started = self.server.ok('POST', '/api/progress/start', {'kind': 'math'}, token=token)
        sid = started['sid']
        self.server.sql('UPDATE progress_sessions SET started = started - 20000 WHERE sid = ?', (sid,))
        questions = started['challenge']
        answers = [
            q['a'] + q['b'] if q['op'] == '+' else
            q['a'] - q['b'] if q['op'] == '-' else q['a'] * q['b']
            for q in questions
        ]
        result = self.server.ok('POST', '/api/progress/complete',
                                {'kind': 'math', 'sid': sid, 'answers': answers}, token=token)
        self.assertEqual(result['awarded'], 50)
        self.assertEqual(result['xp'], 50)

    def test_math_requires_answers_for_each_server_question(self):
        token, _ = self.login('math-missing@example.com')
        sid = self.server.ok('POST', '/api/progress/start', {'kind': 'math'}, token=token)['sid']
        status, data = self.server.request('POST', '/api/progress/complete',
                                           {'kind': 'math', 'sid': sid, 'score': 20}, token=token)
        self.assertEqual(status, 400, data)

    def _add_scheduled_course(self, key, start_at, end_at):
        data = {
            'id': key, 'title': 'Scheduled course', 'modules': 2,
            'startAt': start_at, 'endAt': end_at,
        }
        self.server.sql(
            'INSERT INTO content(kind, key, title, data, sort, created, updated) '
            'VALUES (?, ?, ?, ?, ?, ?, ?)',
            ('course', key, 'Scheduled course', json.dumps(data), 0, 1, 1),
        )

    def _enroll_in_course(self, user_id, key):
        self.server.sql(
            'INSERT INTO enrollments(user_id, course_id, teacher, cls, cls_id, time, room, created) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            (user_id, key, 'Teacher', 'Class A', 'class-a', '09:00', 'Room 1', 1),
        )

    def test_course_progress_is_blocked_before_start(self):
        token, user = self.login('future-course@example.com')
        now = datetime.datetime.now().replace(microsecond=0)
        start_at = (now + datetime.timedelta(days=1)).isoformat()
        end_at = (now + datetime.timedelta(days=8)).isoformat()
        self._add_scheduled_course('future-course', start_at, end_at)
        self._enroll_in_course(user['id'], 'future-course')
        status, data = self.server.request(
            'POST', '/api/progress/start', {'kind': 'course', 'id': 'future-course'}, token=token)
        self.assertEqual(status, 403, data)
        self.assertIn('başlamady', data['error'])

    def test_course_progress_is_blocked_after_end_even_for_existing_session(self):
        token, user = self.login('ended-course@example.com')
        now = datetime.datetime.now().replace(microsecond=0)
        start_at = (now - datetime.timedelta(days=2)).isoformat()
        end_at = (now + datetime.timedelta(days=2)).isoformat()
        self._add_scheduled_course('active-course', start_at, end_at)
        self._enroll_in_course(user['id'], 'active-course')
        started = self.server.ok(
            'POST', '/api/progress/start', {'kind': 'course', 'id': 'active-course'}, token=token)
        expired_data = {
            'id': 'active-course', 'title': 'Scheduled course', 'modules': 2,
            'startAt': start_at,
            'endAt': (now - datetime.timedelta(minutes=1)).isoformat(),
        }
        self.server.sql(
            'UPDATE content SET data = ? WHERE kind = ? AND key = ?',
            (json.dumps(expired_data), 'course', 'active-course'),
        )
        status, data = self.server.request(
            'POST', '/api/progress/complete',
            {'kind': 'module', 'id': 'active-course', 'index': 0, 'sid': started['sid']},
            token=token,
        )
        self.assertEqual(status, 403, data)
        self.assertIn('gutardy', data['error'])

    # ---------- rev / 409 ----------
    def test_stale_revision_returns_409_with_server_copy(self):
        token, _ = self.login('rev@example.com')
        me = self.server.ok('GET', '/api/me', token=token)
        rev = me['data']['rev']
        self.server.ok('PUT', '/api/data', {'rev': rev, 'collection': ['Kitap A']}, token=token)
        stale = self.server.request('PUT', '/api/data', {'rev': rev, 'collection': ['Kitap B']},
                                    token=token)
        self.assertEqual(stale[0], 409)
        self.assertTrue(stale[1]['conflict'])
        self.assertIn('collection', stale[1]['data'])
        self.assertEqual(stale[1]['data']['collection'], ['Kitap A'])

    def test_concurrent_updates_do_not_silently_lose_data(self):
        token, _ = self.login('race@example.com')
        me = self.server.ok('GET', '/api/me', token=token)
        rev = me['data']['rev']
        results = []

        def worker(name):
            status, res = self.put_data(token, {'rev': rev, 'collection': [name]})
            results.append((name, status))

        threads = [threading.Thread(target=worker, args=('Kitap-%d' % i,)) for i in range(6)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        ok = [r for r in results if r[1] == 200]
        conflict = [r for r in results if r[1] == 409]
        self.assertEqual(len(ok), 1, 'bir rev bilen birden köp ýazgy kabul edildi: %r' % results)
        self.assertEqual(len(ok) + len(conflict), 6, 'garaşylmadyk jogap: %r' % results)


    # ---------- ýazylmalar ----------
    def test_enroll_validated_against_course_and_teacher(self):
        token, _ = self.login('enroll@example.com')
        me = self.server.ok('GET', '/api/me', token=token)
        body = {'rev': me['data']['rev'], 'enroll': {
            self.course_id: {'teacher': self.teacher, 'clsId': 'c-a'},
            'yok-beyle-kurs': {'teacher': 'X', 'clsId': 'c-a'},
        }}
        self.server.ok('PUT', '/api/data', body, token=token)
        enroll = self.server.ok('GET', '/api/me', token=token)['data']['enroll']
        self.assertIn(self.course_id, enroll)
        self.assertNotIn('yok-beyle-kurs', enroll)
        # Synp maglumaty katalogdan alynýar (müşderiden däl)
        self.assertEqual(enroll[self.course_id]['cls'], 'Synp A')
        self.assertEqual(enroll[self.course_id]['room'], 'Room 1')
        self.assertEqual(enroll[self.course_id]['time'], '09:00 - 10:20')

    def test_enroll_rejects_wrong_teacher_and_unknown_class(self):
        token, _ = self.login('enroll2@example.com')
        me = self.server.ok('GET', '/api/me', token=token)
        body = {'rev': me['data']['rev'], 'enroll': {
            self.course_id: {'teacher': 'Nätanys Mugallym', 'clsId': 'c-a'}}}
        self.server.ok('PUT', '/api/data', body, token=token)
        self.assertEqual(self.server.ok('GET', '/api/me', token=token)['data']['enroll'], {})
        me = self.server.ok('GET', '/api/me', token=token)
        body = {'rev': me['data']['rev'], 'enroll': {
            self.course_id: {'teacher': self.teacher, 'clsId': 'hack-class'}}}
        self.server.ok('PUT', '/api/data', body, token=token)
        self.assertEqual(self.server.ok('GET', '/api/me', token=token)['data']['enroll'], {})

    def test_staff_cannot_self_enroll_via_data(self):
        owner, _ = self.server.login('boss@example.com')
        me = self.server.ok('GET', '/api/me', token=owner)
        body = {'rev': me['data']['rev'], 'enroll': {
            self.course_id: {'teacher': self.teacher, 'clsId': 'c-a'}}}
        self.server.ok('PUT', '/api/data', body, token=owner)
        self.assertEqual(self.server.ok('GET', '/api/me', token=owner)['data']['enroll'], {})

    def test_old_device_does_not_delete_enrollments(self):
        token, user = self.login('device-a@example.com')
        me = self.server.ok('GET', '/api/me', token=token)
        self.server.ok('PUT', '/api/data', {'rev': me['data']['rev'], 'enroll': {
            self.course_id: {'teacher': self.teacher, 'clsId': 'c-a'}}}, token=token)
        me = self.server.ok('GET', '/api/me', token=token)
        self.server.ok('PUT', '/api/data', {'rev': me['data']['rev'], 'collection': []}, token=token)
        enroll = self.server.ok('GET', '/api/me', token=token)['data']['enroll']
        self.assertIn(self.course_id, enroll, 'köne enjam ýazylmany pozdy')
        me = self.server.ok('GET', '/api/me', token=token)
        self.server.ok('PUT', '/api/data', {'rev': me['data']['rev'], 'enroll': {}}, token=token)
        self.assertIn(self.course_id, self.server.ok('GET', '/api/me', token=token)['data']['enroll'])

    # ---------- çäkler ----------
    def test_oversized_progress_is_rejected(self):
        token, _ = self.login('big@example.com')
        me = self.server.ok('GET', '/api/me', token=token)
        big = {'rev': me['data']['rev'], 'junk': 'x' * 100000, 'collection': []}
        for i in range(12):
            big['k%d' % i] = ['y' * 1900 for _ in range(200)]
        status, data = self.put_data(token, big)
        self.assertIn(status, (400, 413), data)

    def test_progress_fields_are_bounded(self):
        token, _ = self.login('bounds@example.com')
        me = self.server.ok('GET', '/api/me', token=token)
        body = {'rev': me['data']['rev'],
                'courses': {self.course_id: [0, 1, 55, -3, 'x', 2]},
                'video': {'l1': {'done': True, 'at': 'nope'}}}
        self.server.ok('PUT', '/api/data', body, token=token)
        data = self.server.ok('GET', '/api/me', token=token)['data']
        self.assertEqual(data['courses'][self.course_id], [0, 1, 2])
        self.assertEqual(data['video']['l1'], {'done': True, 'at': 0})

    def test_unknown_fields_are_kept_but_bounded(self):
        token, _ = self.login('unknown@example.com')
        me = self.server.ok('GET', '/api/me', token=token)
        body = {'rev': me['data']['rev'], 'futureField': {'a': [1, 2, 3], 's': 'z' * 5000}}
        self.server.ok('PUT', '/api/data', body, token=token)
        data = self.server.ok('GET', '/api/me', token=token)['data']
        self.assertEqual(data['futureField']['a'], [1, 2, 3])
        self.assertLessEqual(len(data['futureField']['s']), 2000)


if __name__ == '__main__':
    unittest.main()
