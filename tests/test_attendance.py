"""Ýoklama: kod bilen barlag, gaýtadan bellenmezlik, eýelik we konum barlagy."""
import unittest

from _support import TestServer


class AttendanceTest(unittest.TestCase):
    server = None
    owner = None

    @classmethod
    def setUpClass(cls):
        cls.server = TestServer()
        cls.owner, _ = cls.server.login('boss@example.com')

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def make_teacher(self, email):
        token, user = self.server.login(email)
        self.server.ok('POST', '/api/admin/role', {'id': user['id'], 'role': 'teacher'},
                       token=self.owner)
        return self.server.login(email, role='teacher')

    def make_course(self, token, name, title):
        data = self.server.ok('POST', '/api/admin/content', {
            'kind': 'course', 'data': {'id': '', 'title': title, 'code': 'ATT', 'cat': 'own',
                                       'level': 'Başlangyç', 'modules': 3, 'sub': '(synap)',
                                       'teachers': [name]}}, token=token, expect=201)
        return data['item']['id']

    def create_session(self, token, course_id, **extra):
        body = {'courseId': course_id, 'minutes': 30, 'geoOn': False}
        body.update(extra)
        return self.server.request('POST', '/api/attendance/sessions', body, token=token)

    def enroll(self, token, course_id, teacher):
        me = self.server.ok('GET', '/api/me', token=token)
        self.server.ok('PUT', '/api/data', {'rev': me['data']['rev'],
                                            'enroll': {course_id: {'teacher': teacher,
                                                                   'clsId': 'c-a'}}}, token=token)

    def test_checkin_flow_and_duplicate_protection(self):
        ttoken, tuser = self.make_teacher('att-teacher@example.com')
        course_id = self.make_course(ttoken, tuser['name'], 'Ýoklama kursy')
        status, res = self.create_session(ttoken, course_id)
        self.assertEqual(status, 201, res)
        code = res['session']['code']

        stoken, suser = self.server.login('att-student@example.com')
        self.enroll(stoken, course_id, tuser['name'])
        status, chk = self.server.request('POST', '/api/attendance/checkin',
                                          {'code': code}, token=stoken)
        self.assertEqual(status, 201, chk)
        self.assertEqual(chk['status'], 'present')
        status, dup = self.server.request('POST', '/api/attendance/checkin',
                                          {'code': code}, token=stoken)
        self.assertEqual(status, 409, dup)
        status, bad = self.server.request('POST', '/api/attendance/checkin',
                                          {'code': 'ZZZZZZ'}, token=stoken)
        self.assertEqual(status, 404, bad)

    def test_unenrolled_student_cannot_check_in(self):
        ttoken, tuser = self.make_teacher('att-teacher2@example.com')
        course_id = self.make_course(ttoken, tuser['name'], 'Başga kurs')
        status, res = self.create_session(ttoken, course_id)
        code = res['session']['code']
        stoken, _ = self.server.login('att-outsider@example.com')
        status, data = self.server.request('POST', '/api/attendance/checkin',
                                           {'code': code}, token=stoken)
        self.assertEqual(status, 403, data)

    def test_closed_and_expired_sessions(self):
        ttoken, tuser = self.make_teacher('att-teacher3@example.com')
        course_id = self.make_course(ttoken, tuser['name'], 'Wagt synagy')
        status, res = self.create_session(ttoken, course_id)
        sid = res['session']['id']
        code = res['session']['code']
        stoken, _ = self.server.login('att-late@example.com')
        self.enroll(stoken, course_id, tuser['name'])
        self.server.sql('UPDATE att_sessions SET ends = ? WHERE id = ?', (1, sid))
        status, data = self.server.request('POST', '/api/attendance/checkin',
                                           {'code': code}, token=stoken)
        self.assertEqual(status, 400, data)
        status, res2 = self.create_session(ttoken, course_id)
        sid2 = res2['session']['id']
        code2 = res2['session']['code']
        self.server.ok('PATCH', '/api/attendance/sessions/%d' % sid2,
                       {'status': 'closed'}, token=ttoken)
        status, data = self.server.request('POST', '/api/attendance/checkin',
                                           {'code': code2}, token=stoken)
        self.assertEqual(status, 400, data)

    def test_geo_requires_coordinates_and_range(self):
        ttoken, tuser = self.make_teacher('att-teacher4@example.com')
        course_id = self.make_course(ttoken, tuser['name'], 'Konum kursy')
        status, res = self.create_session(ttoken, course_id, geoOn=True, lat=37.95, lng=58.38,
                                          radiusM=80)
        self.assertEqual(status, 201, res)
        code = res['session']['code']
        stoken, _ = self.server.login('att-geo@example.com')
        self.enroll(stoken, course_id, tuser['name'])
        status, data = self.server.request('POST', '/api/attendance/checkin',
                                           {'code': code}, token=stoken)
        self.assertEqual(status, 400, data)
        status, data = self.server.request('POST', '/api/attendance/checkin',
                                           {'code': code, 'lat': 38.5, 'lng': 58.38}, token=stoken)
        self.assertEqual(status, 403, data)
        status, data = self.server.request('POST', '/api/attendance/checkin',
                                           {'code': code, 'lat': 37.9501, 'lng': 58.3801}, token=stoken)
        self.assertEqual(status, 201, data)

    def test_only_session_owner_manages_session(self):
        t1, u1 = self.make_teacher('att-owner@example.com')
        t2, u2 = self.make_teacher('att-other@example.com')
        course_id = self.make_course(t1, u1['name'], 'Eýelik kursy')
        status, res = self.create_session(t1, course_id)
        sid = res['session']['id']
        status, data = self.server.request('PATCH', '/api/attendance/sessions/%d' % sid,
                                           {'status': 'closed'}, token=t2)
        self.assertEqual(status, 403, data)
        status, data = self.server.request('POST', '/api/attendance/sessions/%d/mark' % sid,
                                           {'email': u1['email'], 'status': 'present'}, token=t2)
        self.assertEqual(status, 403, data)

    def test_student_cannot_create_session_or_mark(self):
        ttoken, tuser = self.make_teacher('att-teacher5@example.com')
        course_id = self.make_course(ttoken, tuser['name'], 'Rugsat kursy')
        status, res = self.create_session(ttoken, course_id)
        sid = res['session']['id']
        stoken, suser = self.server.login('att-nomark@example.com')
        status, _ = self.server.request('POST', '/api/attendance/sessions',
                                        {'courseId': course_id, 'minutes': 30, 'geoOn': False},
                                        token=stoken)
        self.assertEqual(status, 403)
        status, _ = self.server.request('POST', '/api/attendance/sessions/%d/mark' % sid,
                                        {'email': suser['email'], 'status': 'present'}, token=stoken)
        self.assertEqual(status, 403)
        status, _ = self.server.request('POST', '/api/attendance',
                                        {'email': suser['email'], 'course': 'Hack',
                                         'status': 'present'}, token=stoken)
        self.assertEqual(status, 403)

    def test_teacher_manual_mark_and_log(self):
        ttoken, tuser = self.make_teacher('att-mark@example.com')
        course_id = self.make_course(ttoken, tuser['name'], 'Elle bellik kursy')
        status, res = self.create_session(ttoken, course_id)
        sid = res['session']['id']
        stoken, suser = self.server.login('att-marked@example.com')
        data = self.server.ok('POST', '/api/attendance/sessions/%d/mark' % sid,
                              {'email': suser['email'], 'status': 'late', 'note': 'giç geldi'},
                              token=ttoken)
        self.assertEqual(data['status'], 'late')
        rows = self.server.sql("SELECT action FROM activity_log "
                               "WHERE action = 'attendance.session_mark'", fetch=True)
        self.assertTrue(rows)


if __name__ == '__main__':
    unittest.main()

