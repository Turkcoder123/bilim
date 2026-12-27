"""Ygtyýarlyk: üstünlik derejesi (vertical) we gapdal (horizontal) çäklendirmeler."""
import json
import unittest

from _support import TestServer


class PermissionTest(unittest.TestCase):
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
    def make_user(self, email, role='student'):
        token, user = self.server.login(email)
        if role != 'student':
            self.server.ok('POST', '/api/admin/role', {'id': user['id'], 'role': role},
                           token=self.owner)
            token, user = self.server.login(email, role=role)
        return token, user

    def create_course(self, token, title='Test kurs'):
        data = self.server.ok('POST', '/api/admin/content', {
            'kind': 'course',
            'data': {'id': '', 'title': title, 'code': 'TST', 'cat': 'own', 'level': 'Başlangyç',
                     'modules': 3, 'sub': '(synag)', 'teachers': ['Mugallym Bir']}}, token=token, expect=201)
        return data['item']

    # ---------- oturum derejesi ----------
    def test_student_cannot_use_admin_endpoints(self):
        token, user = self.make_user('student-perm@example.com')
        for method, path, body in (
                ('GET', '/api/admin/users', None),
                ('POST', '/api/admin/role', {'id': user['id'], 'role': 'admin'}),
                ('POST', '/api/admin/user/perms', {'id': user['id'], 'perms': ['users.view']}),
                ('GET', '/api/admin/logs', None),
                ('GET', '/api/admin/codes', None),
                ('POST', '/api/admin/codes', {'purpose': 'invite', 'role': 'teacher'}),
                ('GET', '/api/admin/enrollments', None),
                ('GET', '/api/admin/attendance', None),
                ('GET', '/api/admin/xp', None),
                ('POST', '/api/admin/content', {'kind': 'course', 'data': {'title': 'Hack'}}),
                ('POST', '/api/attendance', {'email': 'x@example.com', 'course': 'Hack',
                                             'status': 'present'})):
            status, _ = self.server.request(method, path, body, token=token)
            self.assertEqual(status, 403, '%s %s okuwça açyk' % (method, path))

    def test_teacher_cannot_edit_another_teachers_content(self):
        t1, _ = self.make_user('teacher-one@example.com', 'teacher')
        t2, _ = self.make_user('teacher-two@example.com', 'teacher')
        item = self.create_course(t1, 'Birinji kurs')
        cid = item['_id']
        status, _ = self.server.request('PUT', '/api/admin/content/%d' % cid,
                                        {'data': {'title': 'Basyp alnan'}}, token=t2)
        self.assertEqual(status, 403)
        status, _ = self.server.request('DELETE', '/api/admin/content/%d' % cid, token=t2)
        self.assertEqual(status, 403)
        self.server.ok('PUT', '/api/admin/content/%d' % cid,
                       {'data': {'title': 'Birinji kurs (täze)'}}, token=t1)

    def test_teacher_cannot_create_course_code_for_other_course(self):
        t1, _ = self.make_user('teacher-a@example.com', 'teacher')
        t2, _ = self.make_user('teacher-b@example.com', 'teacher')
        item = self.create_course(t1, 'A kursy')
        status, _ = self.server.request('POST', '/api/admin/codes',
                                        {'purpose': 'course', 'courseId': item['id'],
                                         'minutes': 30}, token=t2)
        self.assertEqual(status, 403)
        data = self.server.ok('POST', '/api/admin/codes',
                              {'purpose': 'course', 'courseId': item['id'], 'minutes': 30}, token=t1)
        self.assertTrue(data['code']['code'].startswith('BILIM-'))

    def test_teacher_cannot_create_invite_codes(self):
        token, _ = self.make_user('teacher-invite@example.com', 'teacher')
        status, _ = self.server.request('POST', '/api/admin/codes',
                                        {'purpose': 'invite', 'role': 'teacher'}, token=token)
        self.assertEqual(status, 403)


    # ---------- admin çäkleri ----------
    def test_admin_cannot_grant_perms_it_does_not_have(self):
        admin, _ = self.make_user('admin-one@example.com', 'admin')
        _, target = self.make_user('target-user@example.com', 'teacher')
        # 'codes.admin' diňe owner-de bar
        status, data = self.server.request('POST', '/api/admin/user/perms',
                                           {'id': target['id'], 'perms': ['codes.admin']},
                                           token=admin)
        self.assertEqual(status, 403, data)
        ok = self.server.ok('POST', '/api/admin/user/perms',
                            {'id': target['id'], 'perms': ['users.view']}, token=admin)
        self.assertIn('users.view', ok['user']['perms'])

    def test_admin_cannot_create_code_with_codes_admin_perm(self):
        admin, _ = self.make_user('admin-two@example.com', 'admin')
        status, data = self.server.request('POST', '/api/admin/codes',
                                           {'purpose': 'invite', 'role': 'teacher',
                                            'perms': ['codes.admin', 'users.view'],
                                            'minutes': 30}, token=admin)
        self.assertEqual(status, 403, data)

    def test_admin_cannot_modify_other_admin(self):
        admin1, _ = self.make_user('admin-a@example.com', 'admin')
        _, user2 = self.make_user('admin-b@example.com', 'admin')
        status, data = self.server.request('POST', '/api/admin/role',
                                           {'id': user2['id'], 'role': 'student'}, token=admin1)
        self.assertEqual(status, 403, data)
        status, data = self.server.request('POST', '/api/admin/user/perms',
                                           {'id': user2['id'], 'perms': ['users.view']},
                                           token=admin1)
        self.assertEqual(status, 403, data)
        self.server.ok('POST', '/api/admin/user/perms',
                       {'id': user2['id'], 'perms': sorted(['users.view', 'content.course'])},
                       token=self.owner)

    def test_code_shared_ids_must_be_editable_by_creator(self):
        t1, _ = self.make_user('teacher-share@example.com', 'teacher')
        admin, _ = self.make_user('admin-share@example.com', 'admin')
        item = self.create_course(t1, 'Paýlaşma synagy')
        data = self.server.ok('POST', '/api/admin/codes',
                              {'purpose': 'invite', 'role': 'teacher', 'minutes': 30,
                               'shared': [item['_id'], 999999]}, token=admin)
        row = self.server.sql('SELECT meta FROM access_codes WHERE code = ?',
                              (data['code']['code'],), fetch=True)[0]
        meta = json.loads(row['meta'] or '{}')
        self.assertEqual(meta.get('shared'), [item['_id']])
        course_code = self.server.ok('POST', '/api/admin/codes',
                                     {'purpose': 'course', 'courseId': item['id'], 'minutes': 30,
                                      'shared': [item['_id']], 'perms': ['users.view']}, token=admin)
        row = self.server.sql('SELECT meta FROM access_codes WHERE code = ?',
                              (course_code['code']['code'],), fetch=True)[0]
        meta = json.loads(row['meta'] or '{}')
        self.assertNotIn('shared', meta)
        self.assertNotIn('perms', meta)

    def test_access_code_role_comes_from_server_not_frontend(self):
        """Kodyň roly serwerde kesgitlenýär — UI-da saýlanan rol ahmiýetsiz."""
        owner_code = self.server.ok('POST', '/api/admin/codes',
                                    {'purpose': 'invite', 'role': 'teacher', 'minutes': 30},
                                    token=self.owner)
        code = owner_code['code']['code']
        status, data = self.server.request('POST', '/api/auth', {
            'identifier': 'code-test@example.com', 'password': 'Parol12345',
            'role': 'admin', 'accessCode': code})
        self.assertEqual(status, 400)
        self.assertIn('Code', data['error'])
        status, res = self.server.request('POST', '/api/auth', {
            'identifier': 'code-test@example.com', 'password': 'Parol12345',
            'role': 'teacher', 'accessCode': code})
        self.assertEqual(status, 200, res)
        status, ver = self.server.request('POST', '/api/auth/verify',
                                          {'email': 'code-test@example.com', 'code': res['devCode']})
        self.assertEqual(status, 200, ver)
        self.assertEqual(ver['user']['role'], 'teacher')


if __name__ == '__main__':
    unittest.main()
