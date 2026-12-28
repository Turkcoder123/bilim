"""Staff accounts must not use student learning, exam, or XP actions."""
import unittest

from _support import TestServer


class StaffStudentSeparationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = TestServer()
        cls.owner, _ = cls.server.login('boss@example.com')

    @classmethod
    def tearDownClass(cls):
        cls.server.stop()

    def make_role(self, email, role):
        token, user = self.server.login(email)
        self.server.ok('POST', '/api/admin/role', {'id': user['id'], 'role': role},
                       token=self.owner)
        token, user = self.server.login(email)
        return token, user

    def test_teacher_admin_and_owner_cannot_use_student_actions(self):
        accounts = [('teacher-role@example.com', 'teacher'),
                    ('admin-role@example.com', 'admin'),
                    ('boss@example.com', 'owner')]
        for email, role in accounts:
            token = self.owner if role == 'owner' else self.make_role(email, role)[0]
            for method, path, body in (
                ('POST', '/api/progress/start', {'kind': 'memory'}),
                ('POST', '/api/progress/complete', {'kind': 'memory', 'sid': 'invalid'}),
                ('POST', '/api/exams/not-a-real-exam/start', {'id': 'not-a-real-exam'}),
                ('POST', '/api/exams/attempt/999999/answer', {'index': 0, 'option': 0}),
                ('POST', '/api/exams/attempt/999999/finish', {}),
                ('GET', '/api/xp/history', None),
                ('GET', '/api/ranking', None),
                ('POST', '/api/enroll/code', {'code': 'BILIM-INVALID-CODE'}),
            ):
                status, data = self.server.request(method, path, body, token=token)
                self.assertEqual(status, 403, '%s %s allowed for %s: %r' % (method, path, role, data))

    def test_course_assignment_and_schedule_are_persisted(self):
        teacher, teacher_user = self.make_role('assigned-teacher@example.com', 'teacher')
        listed = self.server.ok('GET', '/api/courses/teachers', token=self.owner)
        self.assertTrue(any(int(t['id']) == int(teacher_user['id']) for t in listed['teachers']))
        res = self.server.ok('POST', '/api/courses', {
            'title': 'Scheduled course',
            'code': 'SCH',
            'level': 'Orta',
            'modules': 4,
            'teacherId': teacher_user['id'],
            'startAt': '2027-01-15T09:00',
            'durationMonths': 3,
        }, token=self.owner, expect=201)
        course = res['course']
        self.assertEqual(course['teacherIds'], [teacher_user['id']])
        self.assertEqual(course['teachers'], [teacher_user['name']])
        self.assertEqual(course['startDate'], '2027-01-15')
        self.assertEqual(course['startAt'], '2027-01-15T09:00')
        self.assertEqual(course['durationMonths'], 3)
        self.assertEqual(course['endDate'], '2027-04-15')
        self.assertEqual(course['endAt'], '2027-04-15T09:00')
        # Assigned teacher receives edit access without becoming the content owner.
        item_id = course['_id']
        updated = self.server.ok('PUT', '/api/admin/content/%s' % item_id,
                                 {'data': dict(course, title='Assigned teacher edited')},
                                 token=teacher)
        self.assertEqual(updated['item']['title'], 'Assigned teacher edited')

    def test_teacher_cannot_assign_another_teacher_to_own_course(self):
        teacher, user = self.make_role('teacher-self@example.com', 'teacher')
        other, other_user = self.make_role('teacher-other@example.com', 'teacher')
        status, data = self.server.request('POST', '/api/courses', {
            'title': 'Forbidden assignment',
            'modules': 2,
            'teacherId': other_user['id'],
            'startAt': '2027-02-01T10:30',
            'durationMonths': 2,
        }, token=teacher)
        self.assertEqual(status, 403, data)


if __name__ == '__main__':
    unittest.main()
