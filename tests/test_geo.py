"""Ýoklama geofence (P0): koordinatalaryň aralygy we sonlylygy.

NaN, Infinity, aralykdan çykan sanlar we 360° süýşürilen nokatlar kabul
edilmeýär — olar hasaplamada «0 metr» ýaly netije berip geofence-i aýlap biler.
"""
import unittest

from _support import TestServer

CENTER = (37.95, 58.38)


class GeoTest(unittest.TestCase):
    server = None
    owner = None

    @classmethod
    def setUpClass(cls):
        cls.server = TestServer()
        cls.owner, _ = cls.server.login('boss@example.com')

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    # ---------- kömekçiler ----------
    def make_teacher(self, email):
        token, user = self.server.login(email)
        self.server.ok('POST', '/api/admin/role', {'id': user['id'], 'role': 'teacher'}, token=self.owner)
        return self.server.login(email, role='teacher')

    def make_course(self, token, name, title):
        return self.server.ok('POST', '/api/admin/content', {
            'kind': 'course', 'data': {'id': '', 'title': title, 'code': 'GEO', 'cat': 'own',
                                       'level': 'Başlangyç', 'modules': 2, 'sub': '(geo)',
                                       'teachers': [name]}}, token=token, expect=201)['item']['id']

    def open_session(self, token, course_id, lat=CENTER[0], lng=CENTER[1]):
        return self.server.request('POST', '/api/attendance/sessions', {
            'courseId': course_id, 'minutes': 30, 'geoOn': True, 'lat': lat, 'lng': lng,
            'radiusM': 80}, token=token)

    def enrolled_student(self, email, course_id, teacher):
        token, user = self.server.login(email)
        me = self.server.ok('GET', '/api/data', token=token)
        self.server.ok('PUT', '/api/data', {'rev': me['rev'], 'enroll': {
            course_id: {'teacher': teacher, 'clsId': 'c-a'}}}, token=token)
        return token

    def prepare(self, prefix):
        ttoken, tuser = self.make_teacher('%s-teacher@example.com' % prefix)
        course_id = self.make_course(ttoken, tuser['name'], 'Geo kurs ' + prefix)
        status, res = self.open_session(ttoken, course_id)
        self.assertEqual(status, 201, res)
        stoken = self.enrolled_student('%s-student@example.com' % prefix, course_id, tuser['name'])
        return stoken, res['session']['code']

    # ---------- sessiýa döretmek ----------
    def test_session_creation_validates_coordinates(self):
        ttoken, tuser = self.make_teacher('geo-create@example.com')
        course_id = self.make_course(ttoken, tuser['name'], 'Geo döretmek')
        for lat, lng in ((90.5, 58.38), (-90.5, 58.38), (37.95, 180.5), (37.95, -180.5),
                         (float('nan'), 58.38), (37.95, float('inf')), ('abc', 58.38),
                         (None, 58.38)):
            status, data = self.open_session(ttoken, course_id, lat, lng)
            self.assertEqual(status, 400, (lat, lng, data))
        status, res = self.open_session(ttoken, course_id, *CENTER)
        self.assertEqual(status, 201, res)

    def test_session_update_validates_coordinates(self):
        ttoken, tuser = self.make_teacher('geo-update@example.com')
        course_id = self.make_course(ttoken, tuser['name'], 'Geo üýtgetmek')
        status, res = self.open_session(ttoken, course_id)
        sid = res['session']['id']
        status, data = self.server.request('PATCH', '/api/attendance/sessions/%d' % sid,
                                           {'geoOn': True, 'lat': 200, 'lng': 58.38}, token=ttoken)
        self.assertEqual(status, 400, data)
        status, data = self.server.request('PATCH', '/api/attendance/sessions/%d' % sid,
                                           {'geoOn': True, 'lat': float('nan'), 'lng': 58.38},
                                           token=ttoken)
        self.assertEqual(status, 400, data)

    # ---------- okuwçynyň koordinatalary ----------
    def test_checkin_rejects_invalid_coordinates(self):
        stoken, code = self.prepare('geo-bad')
        before = self.server.sql('SELECT COUNT(*) AS n FROM att_marks', fetch=True)[0]['n']
        bad = [
            (90.5, 58.38), (-90.5, 58.38), (37.95, 180.5), (37.95, -180.5),
            (float('nan'), 58.38), (37.95, float('nan')),
            (float('inf'), 58.38), (37.95, float('-inf')),
            ('37.95', 'abc'), (None, None),
            (CENTER[0] + 360, CENTER[1]), (CENTER[0], CENTER[1] + 360),
            (CENTER[0] - 360, CENTER[1] - 360),
        ]
        for lat, lng in bad:
            status, data = self.server.request('POST', '/api/attendance/checkin',
                                               {'code': code, 'lat': lat, 'lng': lng}, token=stoken)
            self.assertEqual(status, 400, (lat, lng, data))
        rows = self.server.sql('SELECT COUNT(*) AS n FROM att_marks', fetch=True)[0]['n']
        self.assertEqual(rows, before, 'nädogry koordinata bilen bellik ýazylýar')

    def test_checkin_accepts_inside_and_rejects_outside(self):
        stoken, code = self.prepare('geo-range')
        status, data = self.server.request('POST', '/api/attendance/checkin',
                                           {'code': code, 'lat': 38.5, 'lng': 58.38}, token=stoken)
        self.assertEqual(status, 403, data)
        self.assertGreater(data.get('distance', 0), 80)
        status, data = self.server.request('POST', '/api/attendance/checkin',
                                           {'code': code, 'lat': CENTER[0] + 0.0001,
                                            'lng': CENTER[1] + 0.0001}, token=stoken)
        self.assertEqual(status, 201, data)
        self.assertLessEqual(data['mark']['distanceM'], 80)

    def test_missing_coordinates_are_rejected(self):
        stoken, code = self.prepare('geo-missing')
        status, data = self.server.request('POST', '/api/attendance/checkin',
                                           {'code': code}, token=stoken)
        self.assertEqual(status, 400, data)
        self.assertIn('Konum', data['error'])

    def test_haversine_unit_ranges(self):
        """Birlik barlagy: aralykdan çykan koordinata -1 (ýalňyz hasap edilmeýär)."""
        import os
        import sys
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        if root not in sys.path:
            sys.path.insert(0, root)
        from app.security import validation as valid
        self.assertIsNone(valid.coord_lat(90.1))
        self.assertIsNone(valid.coord_lat(-90.1))
        self.assertIsNone(valid.coord_lng(180.1))
        self.assertIsNone(valid.coord_lng(-180.1))
        self.assertIsNone(valid.coord_lat(float('nan')))
        self.assertIsNone(valid.coord_lat(float('inf')))
        self.assertIsNone(valid.coord_lat('abc'))
        self.assertEqual(valid.coords_pair(90, 180), (90.0, 180.0))
        self.assertEqual(valid.coords_pair(-90, -180), (-90.0, -180.0))
        self.assertIsNone(valid.coords_pair(CENTER[0] + 360, CENTER[1]))


if __name__ == '__main__':
    unittest.main()

