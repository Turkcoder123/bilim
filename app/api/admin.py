"""Admin HTTP/WebSocket endpoint handlers."""

class AdminAPI:
    def api_admin_logs(self, parsed):
        user = self._require_perm('logs.view')
        if not user:
            return
        q = parse_qs(parsed.query)

        def one(key, default=''):
            return str((q.get(key) or [default])[0]).strip()

        try:
            limit = max(1, min(500, int(one('limit', '100') or 100)))
        except ValueError:
            limit = 100
        try:
            offset = max(0, int(one('offset', '0') or 0))
        except ValueError:
            offset = 0
        try:
            ts_from = int(one('from', '0') or 0)
        except ValueError:
            ts_from = 0
        try:
            ts_to = int(one('to', '0') or 0)
        except ValueError:
            ts_to = 0
        with db() as conn:
            logs, total = log_rows(conn, user, action_prefix=one('action'), who=one('user'),
                                   entity=one('entity'), ts_from=ts_from, ts_to=ts_to,
                                   limit=limit, offset=offset)
        return self._send_json(200, {
            'ok': True, 'logs': logs, 'total': total, 'limit': limit, 'offset': offset,
            'me': {'role': user['role'], 'all': has_perm(user, 'logs.all')}})


    def api_perms(self):
        return self._send_json(200, {
            'ok': True, 'catalog': list(PERM_CATALOG),
            'rolePerms': {k: sorted(v) for k, v in ROLE_PERMS.items()}})

    # ---------- Synaglar: serwer taraply synag sessiýasy (attempt) ----------

    def _require_perm(self, *perms):
        """Izin barlagy (ýok bolsa jogap iberip None gaýtarýar)."""
        user = self._require_user()
        if not user:
            return None
        if not has_perm(user, *perms):
            self._send_json(403, {'error': 'rugsat ýok (gerek: %s)' % ', '.join(perms)})
            return None
        return user


    def _require_manager(self, *perms):
        """Ýönetim uçlary üçin umumy barlag (deslapky: users.view)."""
        return self._require_perm(*(perms or ('users.view',)))


    def api_admin_users(self, parsed):
        user = self._require_manager('users.view')
        if not user:
            return
        q = str((parse_qs(parsed.query).get('q') or [''])[0]).strip().lower()
        with db() as conn:
            if q:
                like = '%' + q + '%'
                rows = conn.execute(
                    'SELECT * FROM users WHERE lower(email) LIKE ? OR lower(name) LIKE ? OR code LIKE ? '
                    'ORDER BY id DESC LIMIT 300', (like, like, like)).fetchall()
            else:
                rows = conn.execute('SELECT * FROM users ORDER BY id DESC LIMIT 300').fetchall()
        users = []
        for r in rows:
            u = row_user(r)
            u['perms'] = sorted(effective_perms(u['role'], r['perms'] if 'perms' in r.keys() else '{}'))
            users.append(u)
        return self._send_json(200, {
            'ok': True, 'me': user['role'], 'users': users,
            'catalog': list(PERM_CATALOG),
            'rolePerms': {k: sorted(v) for k, v in ROLE_PERMS.items()}})


    def api_admin_role(self):
        user = self._require_manager('users.role')
        if not user:
            return
        body = self._read_json()
        role = body.get('role')
        if role not in ('student', 'teacher', 'admin'):
            return self._send_json(400, {'error': 'nädogry rol'})
        if role == 'admin' and user['role'] != 'owner':
            return self._send_json(403, {'error': 'Admin roly diňe Baş ýönetim tarapyndan berilýär'})
        ident = str(body.get('identifier', '')).strip()
        target_id = body.get('id')
        with db() as conn:
            target = None
            if target_id:
                target = conn.execute('SELECT * FROM users WHERE id = ?', (int(target_id),)).fetchone()
            elif ident:
                if re.match(r'^\d{6,10}$', ident):
                    target = conn.execute('SELECT * FROM users WHERE code = ?', (ident,)).fetchone()
                else:
                    target = conn.execute('SELECT * FROM users WHERE email = ?', (ident.lower(),)).fetchone()
            if not target:
                return self._send_json(404, {'error': 'Ulanyjy tapylmady'})
            if target['role'] == 'owner':
                return self._send_json(403, {'error': 'Baş ýönetimiň roly üýtgedilmez'})
            if target['role'] == 'admin' and user['role'] != 'owner':
                # Dereje goragy: admin başga adminiň rolyny üýtgedip bilmez
                return self._send_json(403, {'error': 'Admin hasabyny diňe Baş ýönetim üýtgedip biler'})
            if target['id'] == user['id']:
                return self._send_json(400, {'error': 'Öz roluňyzy üýtgedip bilmersiňiz'})
            old_role = target['role']
            conn.execute('UPDATE users SET role = ?, perms = ? WHERE id = ?',
                         (role, '{}', target['id']))
            conn.commit()
            target = conn.execute('SELECT * FROM users WHERE id = ?', (target['id'],)).fetchone()
            if cfg.REVOKE_SESSIONS_ON_ROLE:
                # Islege görä: rol üýtgände köne sessiýalar ýatyrylýar
                session_store.revoke_all_for_user(conn, target['id'])
        log_activity(user, 'user.role', 'user', target['email'],
                     {'from': old_role, 'to': role, 'id': target['id']},
                     self._client_ip())
        return self._send_json(200, {'ok': True, 'user': row_user(target)})


    def api_admin_user_perms(self):
        """Ulanyjynyň izinlerini belleýär (rol deslapkysyndan grant/deny tapawudy)."""
        user = self._require_manager('users.perms')
        if not user:
            return
        body = self._read_json()
        if not isinstance(body, dict):
            return self._send_json(400, {'error': 'obýekt gerek'})
        try:
            target_id = int(body.get('id'))
        except (TypeError, ValueError):
            return self._send_json(400, {'error': 'id gerek'})
        raw = body.get('perms') if isinstance(body.get('perms'), list) else None
        with db() as conn:
            target = conn.execute('SELECT * FROM users WHERE id = ?', (target_id,)).fetchone()
            if not target:
                return self._send_json(404, {'error': 'Ulanyjy tapylmady'})
            if target['role'] == 'owner' or target['id'] == user['id']:
                return self._send_json(403, {'error': 'Bu hasabyň izinleri üýtgedilmez'})
            if target['role'] == 'admin' and user['role'] != 'owner':
                return self._send_json(403, {'error': 'Admin hasabynyň izinlerini diňe Baş ýönetim üýtgedip biler'})
            base = ROLE_PERMS.get(target['role'], set())
            want = {str(x) for x in raw if str(x) in PERM_IDS} if raw is not None else set(base)
            # Dereje goragy: hiç kim özünde bolmadyk hukugy başga hasaba berip bilmez
            if not want <= user_perms(user):
                return self._send_json(403, {'error': 'Özüňizde bolmadyk izinleri berip bilmersiňiz'})
            payload = {'grant': sorted(want - base), 'deny': sorted(base - want)}
            conn.execute('UPDATE users SET perms = ? WHERE id = ?',
                         (json.dumps(payload, ensure_ascii=False), target['id']))
            conn.commit()
            target = conn.execute('SELECT * FROM users WHERE id = ?', (target['id'],)).fetchone()
        log_activity(user, 'user.perms', 'user', target['email'],
                     {'role': target['role'], 'perms': sorted(effective_perms(target['role'], payload))},
                     self._client_ip())
        return self._send_json(200, {'ok': True, 'user': row_user(target)})


    def api_admin_codes(self):
        user = self._require_manager('codes.manage')
        if not user:
            return
        with db() as conn:
            rows = conn.execute('SELECT * FROM access_codes ORDER BY id DESC LIMIT 100').fetchall()
            students = conn.execute("SELECT COUNT(*) AS n FROM users WHERE role = 'student'").fetchone()['n']
            courses = {str(c.get('id') or c.get('_key')): c.get('title') for c in content_list(conn, 'course')}
        codes = []
        for r in rows:
            item = row_access_code(r)
            item['courseTitle'] = courses.get(str(item.get('courseId') or ''), item.get('meta', {}).get('courseTitle', ''))
            codes.append(item)
        return self._send_json(200, {
            'ok': True, 'me': user['role'], 'students': students,
            'courses': [{'id': cid, 'title': title} for cid, title in courses.items()],
            'codes': codes})


    def _course_code_allowed(self, conn, user, crow):
        """Kurs üçin ýazylma kody döretmek hukugy.

        - owner/admin: haýsydyr bir kurs.
        - mugallym: öz kursy, paýlaşylan kurs, ady kursuň `teachers` sanawynda
          bolan kurs ýa-da eýesiz (ulgam, seed) kurs.
        - Başga mugallymyň hususy kursuna kod döredip bolmaýar.
        """
        if not user or crow is None:
            return False
        if user['role'] in ('owner', 'admin'):
            return True
        if user['role'] != 'teacher' or not has_perm(user, 'content.course'):
            return False
        if content_can_edit(conn, user, crow):
            return True
        owner_id = crow['owner_id'] if 'owner_id' in crow.keys() else None
        if not owner_id:
            return True          # eýesiz (ulgam) kurs
        try:
            data = json.loads(crow['data'])
        except Exception:
            data = {}
        teachers = [str(t).strip().lower() for t in (data.get('teachers') or [])]
        return str(user.get('name') or '').strip().lower() in teachers


    def api_admin_code_create(self):
        user = self._require_user()
        if not user:
            return
        body = self._read_json()
        purpose = str(body.get('purpose') or 'invite').strip()
        role = str(body.get('role') or 'student').strip()
        if purpose == 'course':
            role = 'student'
        # Hukuklar: kurs kody — ähli personel; çakylyk kody — codes.manage (+ admin roly üçin codes.admin)
        if purpose == 'course':
            if user['role'] not in STAFF_ROLES:
                return self._send_json(403, {'error': 'Mugallym diňe kurs kody döredýär'})
        else:
            if not has_perm(user, 'codes.manage'):
                return self._send_json(403, {'error': 'Access code döretmek hukugy ýok'})
            if role == 'admin' and not has_perm(user, 'codes.admin'):
                return self._send_json(403, {'error': 'Admin kody diňe Baş ýönetim döredýär'})
        if role not in ('admin', 'teacher', 'student'):
            return self._send_json(400, {'error': 'nädogry rol'})
        if purpose not in ('invite', 'course'):
            return self._send_json(400, {'error': 'nädogry maksat'})
        minutes = body.get('minutes', ACCESS_TTL_MAX_MIN)
        uses = body.get('uses', None)
        course_id = str(body.get('courseId') or '').strip()
        meta = {}
        for key in ('teacher', 'cls', 'clsId', 'time', 'room'):
            if body.get(key):
                meta[key] = str(body.get(key))[:80]
        # Izinler: `perms` berlen bolsa — şol roluň eklenji hukuklaryna deň (grant/deny)
        actor_perms = user_perms(user)
        raw_perms = body.get('perms')
        if purpose != 'course' and isinstance(raw_perms, list) and role in ('admin', 'teacher', 'student'):
            want = {str(x) for x in raw_perms if str(x) in PERM_IDS}
            # Dereje goragy: kod öz döredijisinde bolmadyk hukugy berip bilmez
            if not want <= actor_perms:
                return self._send_json(403, {'error': 'Kodda özüňizde bolmadyk izinleri berip bolmaýar'})
            base = ROLE_PERMS.get(role, set())
            meta['perms'] = sorted(want - base)
            meta['deny'] = sorted(base - want)
        # Ortak erişim: belli mazmunlar üçin goşmaça mugallym hukugy.
        # Diňe döredijiniň özi üýtgedip bilýän mazmunlary paýlaşylyp bilner
        # (başga mugallymyň hususy işine kod arkaly girip bolmaýar).
        raw_shared = body.get('shared') if isinstance(body.get('shared'), list) else []
        if purpose != 'course' and raw_shared:
            ids = []
            with db() as conn:
                for cid in raw_shared[:50]:
                    try:
                        crow = conn.execute('SELECT * FROM content WHERE id = ?', (int(cid),)).fetchone()
                    except (TypeError, ValueError):
                        crow = None
                    if crow and content_can_edit(conn, user, crow):
                        ids.append(int(crow['id']))
            if ids:
                meta['shared'] = ids
        with db() as conn:
            if purpose == 'course':
                crow = conn.execute("SELECT * FROM content WHERE kind = 'course' AND (key = ? OR CAST(id AS TEXT) = ?)",
                                    (course_id, course_id)).fetchone()
                if not crow:
                    return self._send_json(404, {'error': 'kurs tapylmady'})
                if not self._course_code_allowed(conn, user, crow):
                    # Mugallym diňe öz (ýa-da paýlaşylan/ulgam) kursuna ýazylma kody döredip biler
                    return self._send_json(403, {'error': 'Bu kurs siziň sapagyňyz däl'})
                citem = row_content(crow)
                course_id = str(citem.get('id') or crow['key'] or crow['id'])
                meta.setdefault('courseTitle', citem.get('title') or '')
            if uses in (None, '', 'students', 'all-students'):
                if purpose == 'course':
                    uses = max(1, int(conn.execute("SELECT COUNT(*) AS n FROM users WHERE role = 'student'").fetchone()['n']))
                else:
                    uses = 1
            else:
                uses = int(uses)
            row, plain_code, err = new_access_code(
                conn, role, minutes, uses, user,
                note=str(body.get('note', '') or ''), purpose=purpose,
                course_id=(course_id or None), meta=meta)
            if err:
                return self._send_json(400, {'error': err})
        log_activity(user, 'code.create', 'code', 'id:%d' % row['id'],
                     {'role': role, 'purpose': purpose, 'uses': uses,
                      'perms': sorted(effective_perms(role, {'grant': meta.get('perms') or [],
                                                             'deny': meta.get('deny') or []})),
                      'shared': meta.get('shared') or []},
                     self._client_ip())
        # Plaintext kod DIŇE şu jogapda görkezilýär (soň saklanan hash-den okalmaz)
        return self._send_json(200, {'ok': True, 'code': row_access_code(row, plain=plain_code)})


    def api_enroll_code(self):
        """Okuwçy kurs kody bilen kursa ýazylýar (kod 1 ulanyş sarp edýär)."""
        user = self._require_user()
        if not user:
            return
        if user.get('role') != 'student':
            return self._send_json(403, {'error': 'Kursa diňe okuwçylar ýazylyp biler'})
        body = self._read_json()
        with db() as conn:
            row, err = find_access_code(conn, body.get('code', ''))
            if err:
                return self._send_json(400, {'error': err})
            if (row['purpose'] or '') != 'course':
                return self._send_json(400, {'error': 'Bu kod kurs üçin däl'})
            if row['role'] != 'student':
                return self._send_json(400, {'error': 'Bu kod başga rol üçin'})
            if not consume_access_code(conn, row['code_hash']):
                return self._send_json(409, {'error': 'Kodyň ulanyş haky gutardy'})
            apply_course_code(conn, user, row)
            crow = conn.execute("SELECT * FROM content WHERE kind = 'course' AND (key = ? OR CAST(id AS TEXT) = ?)",
                                (row['course_id'] or '', row['course_id'] or '')).fetchone()
            course = row_content(crow) if crow else {'id': row['course_id']}
            left = conn.execute('SELECT uses_left FROM access_codes WHERE code_hash = ?', (row['code_hash'],)).fetchone()['uses_left']
        log_activity(user, 'enroll.code', 'course', row['course_id'] or '',
                     {'code': 'id:%d' % row['id'], 'course': course.get('title', '')},
                     self._client_ip())
        return self._send_json(200, {'ok': True, 'course': course, 'usesLeft': int(left),
                                     'enroll': _enroll_map(user['id'])})


    def api_admin_codes_list(self):
        return self.api_admin_codes()


    def api_admin_code_revoke(self, cid):
        user = self._require_manager('codes.manage')
        if not user:
            return
        with db() as conn:
            row = conn.execute('SELECT * FROM access_codes WHERE id = ?', (cid,)).fetchone()
            if not row:
                return self._send_json(404, {'error': 'Kod tapylmady'})
            conn.execute('UPDATE access_codes SET revoked = 1 WHERE id = ?', (cid,))
            conn.commit()
            row = conn.execute('SELECT * FROM access_codes WHERE id = ?', (cid,)).fetchone()
        log_activity(user, 'code.revoke', 'code', 'id:%d' % row['id'], {'role': row['role']},
                     self._client_ip())
        return self._send_json(200, {'ok': True, 'code': row_access_code(row)})

    # ---------- Mazmun (content) CRUD ----------

    def api_content(self):
        """Ähli mazmun: kurslar, sapaklar, synaglar, çäreler, kitaplar, oýunlar, otaglar.

        Bearer bar bolsa her elemana `_canEdit` goşulýar (panel üçin).
        """
        user = self._user()
        with db() as conn:
            items = content_list(conn)
            if user:
                items = [content_item_for_user(conn, it, user) for it in items]
        # Synag soraglary/dogry jogaplar we güvenlik kodlary diňe redaktora ýa-da
        # `exam.codes` ygtyýarly mugallyma berilýär (okuwçylara HEMIŞE berilmeýär)
        can_exam_full = bool(user and has_perm(user, 'exam.codes'))
        out = {section: [] for section in CONTENT_SECTION.values()}
        for item in items:
            section = CONTENT_SECTION.get(item.get('_kind'))
            if section:
                out[section].append(_strip_exam(item, full=bool(item.get('_canEdit')) or can_exam_full))
        return self._send_json(200, out)


    def _content_staff(self, kind, row=None, action='create'):
        """Mazmun hukugy: `content.<kind>` izni + eýelik (üýtgetmek/pozmak üçin)."""
        user = self._require_user()
        if not user:
            return None
        if kind not in CONTENT_KINDS:
            self._send_json(400, {'error': 'nädogry mazmun görnüşi'})
            return None
        if action == 'create':
            if not has_perm(user, 'content.%s' % kind):
                self._send_json(403, {'error': 'rugsat ýok: content.%s' % kind})
                return None
            return user
        with db() as conn:
            ok = content_can_edit(conn, user, row)
        if not ok:
            self._send_json(403, {'error': 'Diňe eýesi ýa-da paýlaşylan mugallym üýtgedip biler'})
            return None
        return user


    def api_admin_content_create(self):
        body = self._read_json()
        kind = str(body.get('kind') or '').strip()
        user = self._content_staff(kind)
        if not user:
            return
        data = body.get('data')
        if isinstance(data, str):
            try:
                data = json.loads(data)
            except Exception:
                return self._send_json(400, {'error': 'data JSON nädogry'})
        if not isinstance(data, dict):
            return self._send_json(400, {'error': 'data obýekt bolmaly'})
        data.setdefault('byName', user['name'])
        data.setdefault('authorId', user['id'])
        with db() as conn:
            row, err = save_content(conn, kind, data,
                                    owner={'id': user['id'], 'name': user['name'], 'role': user['role']})
            item = content_item_for_user(conn, row_content(row), user) if row else None
        if err:
            return self._send_json(400, {'error': err})
        log_activity(user, 'content.create', kind, row['id'], {'title': row['title']},
                     self._client_ip())
        return self._send_json(201, {'ok': True, 'item': item})


    def api_admin_content_item(self, cid, method):
        with db() as conn:
            row = conn.execute('SELECT * FROM content WHERE id = ?', (cid,)).fetchone()
        if not row:
            return self._send_json(404, {'error': 'ýazgy tapylmady'})
        user = self._content_staff(row['kind'], row=row, action=('delete' if method == 'DELETE' else 'update'))
        if not user:
            return
        title = row['title']
        if method == 'DELETE':
            with db() as conn:
                cleanup_content_refs(conn, row)
                conn.execute('DELETE FROM content WHERE id = ?', (cid,))
                conn.commit()
            log_activity(user, 'content.delete', row['kind'], cid, {'title': title},
                         self._client_ip())
            return self._send_json(200, {'ok': True})
        body = self._read_json()
        data = body.get('data')
        if isinstance(data, str):
            try:
                data = json.loads(data)
            except Exception:
                return self._send_json(400, {'error': 'data JSON nädogry'})
        if not isinstance(data, dict):
            return self._send_json(400, {'error': 'data obýekt bolmaly'})
        with db() as conn:
            row2, err = save_content(conn, row['kind'], data, cid=cid)
            item = content_item_for_user(conn, row_content(row2), user) if row2 else None
        if err:
            return self._send_json(400, {'error': err})
        log_activity(user, 'content.update', row['kind'], cid, {'title': row2['title']},
                     self._client_ip())
        return self._send_json(200, {'ok': True, 'item': item})


    def api_admin_content_share(self, cid, sid, method):
        """Ortak erişim: mazmuny beýleki mugallymlara paýlaşmak (ýa-da yzyna almak)."""
        user = self._require_user()
        if not user:
            return
        with db() as conn:
            row = conn.execute('SELECT * FROM content WHERE id = ?', (cid,)).fetchone()
            if not row:
                return self._send_json(404, {'error': 'ýazgy tapylmady'})
            if not content_can_edit(conn, user, row) or not has_perm(user, 'content.share'):
                return self._send_json(403, {'error': 'Paýlaşmak hukugy ýok'})
            if method == 'GET':
                shares = conn.execute(
                    'SELECT s.*, u.email AS email, u.name AS name, u.code AS code, u.role AS role '
                    'FROM content_shares s JOIN users u ON u.id = s.user_id '
                    'WHERE s.content_id = ? ORDER BY s.id', (cid,)).fetchall()
                return self._send_json(200, {'ok': True, 'shares': [{
                    'id': s['id'], 'userId': s['user_id'], 'email': s['email'], 'name': s['name'],
                    'code': s['code'] or '', 'role': s['role'], 'canEdit': bool(s['can_edit']),
                    'created': s['created']} for s in shares]})
            if method == 'DELETE':
                if not sid:
                    return self._send_json(400, {'error': 'userId gerek'})
                conn.execute('DELETE FROM content_shares WHERE content_id = ? AND user_id = ?', (cid, sid))
                conn.commit()
                log_activity(user, 'content.unshare', row['kind'], cid,
                             {'with': sid, 'title': row['title']},
                             self._client_ip())
                return self._send_json(200, {'ok': True})
            if method == 'POST':
                body = self._read_json()
                ident = str(body.get('identifier') or body.get('email') or '').strip().lower()
                target = None
                if ident:
                    if re.match(r'^\d{6,10}$', ident):
                        target = conn.execute('SELECT * FROM users WHERE code = ?', (ident,)).fetchone()
                    else:
                        target = conn.execute('SELECT * FROM users WHERE email = ?', (ident,)).fetchone()
                if not target and body.get('userId'):
                    try:
                        target = conn.execute('SELECT * FROM users WHERE id = ?',
                                              (int(body['userId']),)).fetchone()
                    except (TypeError, ValueError):
                        target = None
                if not target:
                    return self._send_json(404, {'error': 'Ulanyjy tapylmady'})
                if target['role'] not in STAFF_ROLES:
                    return self._send_json(400, {'error': 'Diňe mugallym/ýönetim paýlaşylyp bilner'})
                if row['owner_id'] and int(row['owner_id']) == int(target['id']):
                    return self._send_json(400, {'error': 'Bu ulanyjy eýýäm mazmunyň eýesi'})
                conn.execute(
                    'INSERT INTO content_shares(content_id, user_id, can_edit, created_by, created) '
                    'VALUES (?, ?, 1, ?, ?) ON CONFLICT(content_id, user_id) DO UPDATE SET can_edit = 1',
                    (cid, target['id'], user['id'], now_ms()))
                conn.commit()
                log_activity(user, 'content.share', row['kind'], cid,
                             {'with': target['email'], 'title': row['title']},
                             self._client_ip())
                return self._send_json(200, {'ok': True, 'userId': target['id'], 'email': target['email']})
            return self._send_json(400, {'error': 'nädogry haýyş'})


    def api_admin_attendance(self, parsed):
        user = self._require_manager('attendance.manage')
        if not user:
            return
        q = parse_qs(parsed.query)
        email = str((q.get('email') or [''])[0]).strip().lower()
        course = str((q.get('course') or [''])[0]).strip()
        sql = ('SELECT a.*, u.email AS email, u.code AS code, u.name AS uname FROM attendance a '
               'JOIN users u ON u.id = a.user_id')
        where, args = [], []
        if email:
            where.append('lower(u.email) = ?')
            args.append(email)
        if course:
            where.append('a.course = ?')
            args.append(course)
        if user['role'] not in ('owner', 'admin'):
            # Mugallym: diňe özi bellen ýa-da öz kurslary boýunça
            with db() as conn:
                own = [str(c.get('title') or '') for c in content_list(conn, 'course')
                       if (c.get('_owner') or {}).get('id') == user['id']]
            cond = ['a.marked_by = ?']
            args.insert(0, user['id'])
            if own:
                cond.append('a.course IN (%s)' % ','.join('?' for _ in own))
                args[1:1] = own
            where.append('(' + ' OR '.join(cond) + ')')
        if where:
            sql += ' WHERE ' + ' AND '.join(where)
        sql += ' ORDER BY a.date DESC, a.id DESC LIMIT 500'
        with db() as conn:
            rows = conn.execute(sql, args).fetchall()
        return self._send_json(200, {'ok': True, 'records': [{
            'id': r['id'], 'userId': r['user_id'], 'email': r['email'], 'code': r['code'] or '',
            'name': r['uname'], 'course': r['course'], 'date': r['date'], 'status': r['status'],
            'note': r['note'] or '', 'markedBy': r['marked_by'], 'created': r['created'],
        } for r in rows]})


    def api_admin_enrollments(self):
        user = self._require_manager('enrollments.manage')
        if not user:
            return
        with db() as conn:
            rows = conn.execute(
                'SELECT e.*, u.email AS email, u.code AS code, u.name AS uname FROM enrollments e '
                'JOIN users u ON u.id = e.user_id ORDER BY e.id DESC LIMIT 500').fetchall()
        return self._send_json(200, {'ok': True, 'enrollments': [{
            'id': r['id'], 'userId': r['user_id'], 'email': r['email'], 'code': r['code'] or '',
            'name': r['uname'], 'courseId': r['course_id'], 'teacher': r['teacher'], 'cls': r['cls'],
            'clsId': r['cls_id'], 'time': r['time'], 'room': r['room'], 'created': r['created'],
        } for r in rows]})


    def api_admin_enrollment_delete(self, eid):
        user = self._require_manager('enrollments.manage')
        if not user:
            return
        with db() as conn:
            row = conn.execute('SELECT * FROM enrollments WHERE id = ?', (eid,)).fetchone()
            if not row:
                return self._send_json(404, {'error': 'ýazgy tapylmady'})
            conn.execute('DELETE FROM enrollments WHERE id = ?', (eid,))
            conn.commit()
        log_activity(user, 'enrollment.delete', 'enrollment', eid,
                     {'email': row['user_id'], 'course': row['course_id']},
                     self._client_ip())
        return self._send_json(200, {'ok': True})

    # ---------- Ekran/viewport diagnostikasy (diag.log) ----------

    def api_diag(self):
        """Müşderiniň ekran/viewport maglumaty: diag.log (her setir JSON).

        Diňe öz serwerinde ýazylýar, hiç hili şahsy maglumat saklanmaýar —
        PWA/mobil görnüşiň nädip ölçelýändigini anyklamak üçin.
        """
        body = self._read_json()
        if not isinstance(body, dict):
            return self._send_json(400, {'error': 'obýekt gerek'})
        with db() as conn:
            if not rl_allow(conn, 'diag_ip', self._client_ip()):
                return self._send_json(429, {'ok': False, 'error': 'Kän sorag'})
        rec = {}
        for key in ('ua', 'vw', 'vh', 'cw', 'ch', 'sw', 'sh', 'dpr', 'coarse', 'fine',
                    'standalone', 'minimal', 'meta', 'fix', 'rescue', 'side', 'bar', 'tabs', 'tview',
                    'swctl', 'caches', 'href', 'px'):
            val = body.get(key)
            if isinstance(val, (str, int, float, bool)) or val is None:
                rec[key] = val[:220] if isinstance(val, str) else val
            elif isinstance(val, list):
                rec[key] = [str(v)[:40] for v in val[:12]]
        rec['ts'] = now_ms()
        rec['ip'] = self._client_ip()
        line = json.dumps(rec, ensure_ascii=False)[:2000]
        try:
            path = cfg.DIAG_LOG
            with open(path, 'a', encoding='utf-8') as fh:
                fh.write(line + '\n')
            with open(path, encoding='utf-8') as fh:
                lines = fh.readlines()
            if len(lines) > 200:
                with open(path, 'w', encoding='utf-8') as fh:
                    fh.writelines(lines[-200:])
        except Exception:
            pass
        return self._send_json(200, {'ok': True})


    def api_users_summary(self):
        user = self._require_user()
        if not user:
            return
        with db() as conn:
            rows = conn.execute('SELECT role, COUNT(*) AS n FROM users GROUP BY role').fetchall()
        counts = {r['role']: r['n'] for r in rows}
        total = sum(counts.values())
        return self._send_json(200, {
            'students': counts.get('student', 0),
            'teachers': counts.get('teacher', 0),
            'admins': counts.get('admin', 0),
            'owners': counts.get('owner', 0),
            'total': total})

    # ---------- WebSocket ----------
