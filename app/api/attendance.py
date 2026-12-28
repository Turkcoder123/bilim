"""Attendance HTTP/WebSocket endpoint handlers."""

class AttendanceAPI:
    def _ip(self):
        return self._client_ip()


    def _course_teachable(self, conn, user, crow):
        """Mugallym şu kursda sapak geçirip bilermi (eýesi, paýlaşylan ýa-da mugallymlar sanawynda)."""
        if not user or crow is None:
            return False
        if user['role'] in ('owner', 'admin'):
            return True
        if not has_perm(user, 'attendance.session'):
            return False
        if crow['owner_id'] and int(crow['owner_id']) == int(user['id']):
            return True
        if content_shared_with(conn, crow['id'], user['id']):
            return True
        try:
            data = json.loads(crow['data'])
        except Exception:
            data = {}
        teachers = [str(t).strip().lower() for t in (data.get('teachers') or [])]
        return str(user.get('name') or '').strip().lower() in teachers


    def _mark_payload(self, m):
        if not m:
            return None
        return {'status': m['status'], 'method': m['method'], 'at': m['created'],
                'distanceM': m['distance_m'], 'note': m['note'] or '', 'by': m['marked_by']}


    def _att_roster(self, conn, srow):
        """Sessiýanyň okuwçy sanawy: ýazylanlar + bellenenler."""
        cid = str(srow['course_id'] or '')
        enrolled_ids = set()
        if cid:
            enrolled_ids = {r['user_id'] for r in conn.execute(
                'SELECT user_id FROM enrollments WHERE course_id = ?', (cid,)).fetchall()}
        marks = {m['user_id']: m for m in conn.execute(
            'SELECT * FROM att_marks WHERE session_id = ?', (srow['id'],)).fetchall()}
        if enrolled_ids:
            ids = sorted(enrolled_ids | set(marks.keys()))
            rows = conn.execute(
                "SELECT * FROM users WHERE id IN (%s)" % ','.join('?' for _ in ids), ids).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM users WHERE role = 'student' ORDER BY id DESC LIMIT 200").fetchall()
        out = []
        for r in rows:
            m = marks.get(r['id'])
            out.append({'userId': r['id'], 'email': r['email'], 'name': r['name'],
                        'code': r['code'] or '', 'enrolled': r['id'] in enrolled_ids,
                        'mark': self._mark_payload(m) if m else None})
        return out


    def _upsert_attendance_row(self, conn, uid, srow, status, note, marked_by, ts):
        """Sessiýa netijesini umumy `attendance` tablisasyna hem ýazýar."""
        date = srow['date'] or time.strftime('%Y-%m-%d')
        course = (srow['course_title'] or 'Sapak')[:120]
        row = conn.execute('SELECT id FROM attendance WHERE user_id = ? AND course = ? AND date = ?',
                           (uid, course, date)).fetchone()
        if row:
            conn.execute('UPDATE attendance SET status = ?, note = ?, marked_by = ? WHERE id = ?',
                         (status, note, marked_by, row['id']))
            return row['id']
        cur = conn.execute(
            'INSERT INTO attendance(user_id, course, date, status, note, marked_by, created) '
            'VALUES (?, ?, ?, ?, ?, ?, ?)', (uid, course, date, status, note, marked_by, ts))
        return cur.lastrowid


    def api_attendance(self):
        user = self._require_user()
        if not user:
            return
        records = ensure_attendance(user['id'], user['email'], user['role'])
        payload = {'records': records}
        if user['role'] in STAFF_ROLES:
            with db() as conn:
                studs = conn.execute(
                    "SELECT email, name FROM users WHERE role = 'student' ORDER BY id DESC LIMIT 200").fetchall()
                sql = "SELECT * FROM att_sessions WHERE status = 'open' AND ends >= ?"
                args = [now_ms()]
                if user['role'] not in ('owner', 'admin'):
                    sql += ' AND teacher_id = ?'
                    args.append(user['id'])
                sessions = conn.execute(sql + ' ORDER BY id DESC LIMIT 20', args).fetchall()
            payload['students'] = [{'email': r['email'], 'name': r['name']} for r in studs]
            payload['sessions'] = [row_att_session(s) for s in sessions]
        return self._send_json(200, payload)


    def api_attendance_add(self):
        user = self._require_user()
        if not user:
            return
        if user['role'] not in STAFF_ROLES or not has_perm(user, 'attendance.manage'):
            return self._send_json(403, {'error': 'diňe mugallym ýa-da ýönetim ýoklama belläp biler'})
        body = self._read_json()
        if not isinstance(body, dict):
            return self._send_json(400, {'error': 'obýekt gerek'})
        email = str(body.get('email', '')).strip().lower()
        course = str(body.get('course', '')).strip()[:120]
        date = str(body.get('date', '')).strip()[:20] or time.strftime('%Y-%m-%d')
        status = body.get('status') if body.get('status') in ATT_STATUSES else 'present'
        note = str(body.get('note', '')).strip()[:200]
        if not re.match(r'^[^@\s]+@[^@\s]+\.[^@\s]{2,}$', email) or len(course) < 3:
            return self._send_json(400, {'error': 'e-poçta ýa-da kurs nädogry'})
        with db() as conn:
            target = conn.execute('SELECT * FROM users WHERE email = ?', (email,)).fetchone()
            if not target:
                return self._send_json(404, {'error': 'bu e-poçta bilen hasap tapylmady'})
            row = conn.execute('SELECT id FROM attendance WHERE user_id = ? AND course = ? AND date = ?',
                               (target['id'], course, date)).fetchone()
            if row:
                conn.execute('UPDATE attendance SET status = ?, note = ?, marked_by = ? WHERE id = ?',
                             (status, note, user['id'], row['id']))
                aid = row['id']
            else:
                cur = conn.execute(
                    'INSERT INTO attendance(user_id, course, date, status, note, marked_by, created) '
                    'VALUES (?, ?, ?, ?, ?, ?, ?)',
                    (target['id'], course, date, status, note, user['id'], now_ms()))
                aid = cur.lastrowid
            conn.commit()
        log_activity(user, 'attendance.mark', 'attendance', aid,
                     {'student': target['email'], 'course': course, 'date': date, 'status': status},
                     self._client_ip())
        return self._send_json(201, {'ok': True, 'id': aid, 'student': target['email'], 'status': status})


    def api_attendance_delete(self, aid):
        user = self._require_user()
        if not user:
            return
        if user['role'] not in STAFF_ROLES or not has_perm(user, 'attendance.manage'):
            return self._send_json(403, {'error': 'rugsat ýok'})
        with db() as conn:
            row = conn.execute('SELECT * FROM attendance WHERE id = ?', (aid,)).fetchone()
            if not row:
                return self._send_json(404, {'error': 'ýazgy tapylmady'})
            if user['role'] not in ('owner', 'admin') and row['marked_by'] != user['id']:
                return self._send_json(403, {'error': 'Diňe öz bellen ýazgyňyzy pozup bilersiňiz'})
            conn.execute('DELETE FROM attendance WHERE id = ?', (aid,))
            conn.commit()
        log_activity(user, 'attendance.unmark', 'attendance', aid, {'course': row['course']},
                     self._client_ip())
        return self._send_json(200, {'ok': True})

    # ---------- Canly ýoklama sessiýasy (QR / kod / konum) ----------

    def api_att_session_create(self):
        user = self._require_perm('attendance.session')
        if not user:
            return
        body = self._read_json()
        if not isinstance(body, dict):
            return self._send_json(400, {'error': 'obýekt gerek'})
        course_key = str(body.get('courseId') or '').strip()
        course_title = str(body.get('course') or body.get('courseTitle') or '').strip()[:120]
        cls_name = str(body.get('cls') or '').strip()[:60]
        cls_id = str(body.get('clsId') or '').strip()[:40]
        with db() as conn:
            crow = None
            if course_key:
                crow = conn.execute(
                    "SELECT * FROM content WHERE kind = 'course' AND (key = ? OR CAST(id AS TEXT) = ?)",
                    (course_key, course_key)).fetchone()
            if crow is not None:
                citem = row_content(crow)
                course_key = str(citem.get('id') or crow['key'] or crow['id'])
                course_title = str(citem.get('title') or course_title)[:120]
                if not self._course_teachable(conn, user, crow):
                    return self._send_json(403, {'error': 'Bu kurs siziň sapagyňyz däl'})
            if len(course_title) < 3:
                return self._send_json(400, {'error': 'kurs saýlaň ýa-da adyny ýazyň'})
            geo_on = 1 if body.get('geoOn', True) else 0
            try:
                radius = int(body.get('radiusM') or ATT_GEO_DEFAULT_M)
            except (TypeError, ValueError):
                radius = ATT_GEO_DEFAULT_M
            radius = max(ATT_GEO_MIN_M, min(ATT_GEO_MAX_M, radius))
            lat = lng = None
            if geo_on:
                pair = valid.coords_pair(body.get('lat'), body.get('lng'))
                if pair is None:
                    return self._send_json(400, {
                        'error': 'Konum nädogry: lat -90..+90, lng -180..+180 bolmaly '
                                 '— ýa-da konum moduny öçüriň'})
                lat, lng = pair
            try:
                minutes = int(body.get('minutes') or 45)
            except (TypeError, ValueError):
                minutes = 45
            minutes = max(5, min(ATT_SESSION_MAX_MIN, minutes))
            now = now_ms()
            starts = now
            if body.get('startsAt'):
                try:
                    starts = int(body['startsAt'])
                except (TypeError, ValueError):
                    starts = now
                starts = max(now - 60000, min(now + 12 * 3600000, starts))
            ends = starts + minutes * 60000
            code = new_att_code(conn)
            cur = conn.execute(
                'INSERT INTO att_sessions(code, course_id, course_title, cls, cls_id, teacher_id, teacher_name, '
                'date, starts, ends, geo_on, lat, lng, radius_m, status, created) '
                'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (code, course_key, course_title, cls_name, cls_id, user['id'], user['name'],
                 time.strftime('%Y-%m-%d'), starts, ends, geo_on, lat, lng, radius, 'open', now))
            conn.commit()
            srow = conn.execute('SELECT * FROM att_sessions WHERE id = ?', (cur.lastrowid,)).fetchone()
            roster = self._att_roster(conn, srow)
        log_activity(user, 'attendance.session_open', 'att_session', srow['id'],
                     {'course': course_title, 'minutes': minutes, 'geoOn': bool(geo_on)}, self._ip())
        return self._send_json(201, {'ok': True, 'session': row_att_session(srow), 'roster': roster})


    def api_att_sessions(self, parsed):
        user = self._require_perm('attendance.session')
        if not user:
            return
        with db() as conn:
            sql = 'SELECT * FROM att_sessions'
            args = []
            if user['role'] not in ('owner', 'admin'):
                sql += ' WHERE teacher_id = ?'
                args.append(user['id'])
            sql += ' ORDER BY id DESC LIMIT 30'
            rows = conn.execute(sql, args).fetchall()
            out = []
            for r in rows:
                item = row_att_session(r)
                item['roster'] = self._att_roster(conn, r)
                out.append(item)
        return self._send_json(200, {'ok': True, 'sessions': out})


    def api_att_session_update(self, sid):
        """Sessiýany dolandyrmak: ýapmak / konum moduny öçürmek-ýakmak / uzaltmak."""
        user = self._require_perm('attendance.session')
        if not user:
            return
        body = self._read_json()
        if not isinstance(body, dict):
            return self._send_json(400, {'error': 'obýekt gerek'})
        with db() as conn:
            row = conn.execute('SELECT * FROM att_sessions WHERE id = ?', (sid,)).fetchone()
            if not row:
                return self._send_json(404, {'error': 'Sessiýa tapylmady'})
            if user['role'] not in ('owner', 'admin') and row['teacher_id'] != user['id']:
                return self._send_json(403, {'error': 'Bu sessiýa size degişli däl'})
            sets, vals = [], []
            if 'status' in body:
                st = str(body.get('status') or '')
                if st not in ('open', 'closed'):
                    return self._send_json(400, {'error': 'nädogry ýagdaý'})
                sets.append('status = ?')
                vals.append(st)
                if st == 'closed':
                    sets.append('closed_at = ?')
                    vals.append(now_ms())
                else:
                    sets.append('closed_at = NULL')
            if 'geoOn' in body:
                on = 1 if body.get('geoOn') else 0
                sets.append('geo_on = ?')
                vals.append(on)
                if on:
                    if body.get('lat') is not None or body.get('lng') is not None:
                        pair = valid.coords_pair(body.get('lat'), body.get('lng'))
                        if pair is None:
                            return self._send_json(400, {
                                'error': 'Konum nädogry: lat -90..+90, lng -180..+180 bolmaly'})
                    else:
                        pair = valid.coords_pair(row['lat'], row['lng'])
                    if pair is None:
                        return self._send_json(400, {'error': 'Konum gerek (lat/lng)'})
                    lat, lng = pair
                    sets.append('lat = ?')
                    vals.append(lat)
                    sets.append('lng = ?')
                    vals.append(lng)
            if 'radiusM' in body:
                try:
                    radius = int(body['radiusM'])
                except (TypeError, ValueError):
                    radius = row['radius_m']
                radius = max(ATT_GEO_MIN_M, min(ATT_GEO_MAX_M, radius))
                sets.append('radius_m = ?')
                vals.append(radius)
            if body.get('minutes'):
                try:
                    mins = int(body['minutes'])
                except (TypeError, ValueError):
                    mins = 0
                if mins > 0:
                    sets.append('ends = ?')
                    vals.append(int(row['ends']) + min(ATT_SESSION_MAX_MIN, mins) * 60000)
            if not sets:
                return self._send_json(400, {'error': 'üýtgeşiklik ýok'})
            vals.append(sid)
            conn.execute('UPDATE att_sessions SET ' + ', '.join(sets) + ' WHERE id = ?', vals)
            conn.commit()
            row = conn.execute('SELECT * FROM att_sessions WHERE id = ?', (sid,)).fetchone()
            roster = self._att_roster(conn, row)
        log_activity(user, 'attendance.session_update', 'att_session', sid,
                     {'status': row['status'], 'geoOn': bool(row['geo_on']), 'radiusM': row['radius_m']},
                     self._ip())
        return self._send_json(200, {'ok': True, 'session': row_att_session(row), 'roster': roster})


    def api_att_session_mark(self, sid):
        """Mugallym sessiýada okuwçynyň ýagdaýyny elle belleýär."""
        user = self._require_perm('attendance.manage')
        if not user:
            return
        body = self._read_json()
        if not isinstance(body, dict):
            return self._send_json(400, {'error': 'obýekt gerek'})
        status = body.get('status') if body.get('status') in ATT_STATUSES else ''
        if not status:
            return self._send_json(400, {'error': 'nädogry ýagdaý'})
        note = str(body.get('note') or '').strip()[:200]
        with db() as conn:
            srow = conn.execute('SELECT * FROM att_sessions WHERE id = ?', (sid,)).fetchone()
            if not srow:
                return self._send_json(404, {'error': 'Sessiýa tapylmady'})
            if user['role'] not in ('owner', 'admin') and srow['teacher_id'] != user['id']:
                return self._send_json(403, {'error': 'Bu sessiýa size degişli däl'})
            target = None
            if body.get('userId') is not None:
                try:
                    target = conn.execute('SELECT * FROM users WHERE id = ?', (int(body['userId']),)).fetchone()
                except (TypeError, ValueError):
                    target = None
            elif body.get('email'):
                target = conn.execute('SELECT * FROM users WHERE email = ?',
                                      (str(body['email']).strip().lower(),)).fetchone()
            if not target:
                return self._send_json(404, {'error': 'Okuwçy tapylmady'})
            now = now_ms()
            conn.execute(
                'INSERT INTO att_marks(session_id, user_id, status, method, note, marked_by, created) '
                'VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(session_id, user_id) DO UPDATE SET '
                'status = excluded.status, method = excluded.method, note = excluded.note, '
                'marked_by = excluded.marked_by, created = excluded.created',
                (sid, target['id'], status, 'manual', note, user['id'], now))
            self._upsert_attendance_row(conn, target['id'], srow, status, note, user['id'], now)
            conn.commit()
            m = conn.execute('SELECT * FROM att_marks WHERE session_id = ? AND user_id = ?',
                             (sid, target['id'])).fetchone()
        log_activity(user, 'attendance.session_mark', 'att_session', sid,
                     {'student': target['email'], 'status': status}, self._ip())
        return self._send_json(200, {'ok': True, 'student': target['email'], 'status': status,
                                     'mark': self._mark_payload(m)})


    def api_att_active(self):
        """Okuwçy üçin açyk ýoklama sessiýalary (kod görkezilmeýär — diňe synpda okalýar)."""
        user = self._require_user()
        if not user:
            return
        if user['role'] != 'student':
            return self._send_json(200, {'ok': True, 'sessions': []})
        now = now_ms()
        with db() as conn:
            enrolled = conn.execute('SELECT * FROM enrollments WHERE user_id = ?', (user['id'],)).fetchall()
            course_ids = [str(e['course_id']) for e in enrolled]
            if not course_ids:
                return self._send_json(200, {'ok': True, 'sessions': []})
            rows = conn.execute(
                "SELECT * FROM att_sessions WHERE status = 'open' AND ends >= ? AND starts - ? <= ? "
                "AND course_id IN (%s) ORDER BY id DESC" % ','.join('?' for _ in course_ids),
                [now, ATT_EARLY_MS, now] + course_ids).fetchall()
            marks = {m['session_id']: m for m in conn.execute(
                'SELECT * FROM att_marks WHERE user_id = ?', (user['id'],)).fetchall()}
            out = []
            for r in rows:
                item = row_att_session(r, now)
                item.pop('code', None)
                item.pop('lat', None)
                item.pop('lng', None)
                m = marks.get(r['id'])
                item['myMark'] = self._mark_payload(m) if m else None
                item['canCheckin'] = int(r['starts']) - ATT_EARLY_MS <= now
                out.append(item)
        return self._send_json(200, {'ok': True, 'sessions': out})


    def api_att_checkin(self):
        """Okuwçy kod/QR + (gerek bolsa) konum bilen ýoklamasyny belleýär."""
        user = self._require_user()
        if not user:
            return
        body = self._read_json()
        if not isinstance(body, dict):
            return self._send_json(400, {'error': 'obýekt gerek'})
        code = normalize_att_code(body.get('code'))
        if len(code) < 4:
            return self._send_json(400, {'error': 'Kod nädogry'})
        now = now_ms()
        with db(immediate=True) as conn:
            if not rl_allow(conn, 'checkin_u', user['id']):
                return self._send_json(429, {'error': 'Kän synanyşyk. Biraz wagt geçip synanyşyň'})
            srow = conn.execute('SELECT * FROM att_sessions WHERE code = ?', (code,)).fetchone()
            if not srow:
                return self._send_json(404, {'error': 'Kod tapylmady'})
            if srow['status'] != 'open':
                return self._send_json(400, {'error': 'Ýoklama ýapyldy'})
            if int(srow['ends']) < now:
                return self._send_json(400, {'error': 'Ýoklamanyň wagty gutardy'})
            if int(srow['starts']) - ATT_EARLY_MS > now:
                return self._send_json(400, {'error': 'Ýoklama entek başlamady'})
            course_id = str(srow['course_id'] or '')
            if course_id:
                enr = conn.execute('SELECT 1 FROM enrollments WHERE user_id = ? AND course_id = ?',
                                   (user['id'], course_id)).fetchone()
                if not enr:
                    return self._send_json(403, {'error': 'Siz bu kursa ýazylmadyňyz'})
            prev = conn.execute('SELECT * FROM att_marks WHERE session_id = ? AND user_id = ?',
                                (srow['id'], user['id'])).fetchone()
            if prev:
                return self._send_json(409, {'error': 'Eýýäm bellenildi', 'mark': self._mark_payload(prev)})
            lat = lng = dist = None
            if int(srow['geo_on']):
                given = body.get('lat') is not None and body.get('lng') is not None
                pair = valid.coords_pair(body.get('lat'), body.get('lng')) if given else None
                if pair is None:
                    if not given:
                        return self._send_json(400, {'error': 'Konum gerek — geolokasiýa rugsat beriň'})
                    return self._send_json(400, {
                        'error': 'Konum nädogry: lat -90..+90, lng -180..+180 bolmaly'})
                lat, lng = pair
                center = valid.coords_pair(srow['lat'], srow['lng'])
                if center is None:
                    return self._send_json(400, {'error': 'Sessiýada konum merkezi nädogry'})
                dist = haversine_m(lat, lng, center[0], center[1])
                if dist < 0 or dist > int(srow['radius_m']):
                    return self._send_json(403, {
                        'error': 'Konum daşda: %s m (ruhsat: %s m)' % (dist, srow['radius_m']),
                        'distance': dist, 'radius': int(srow['radius_m'])})
            status = 'late' if now - int(srow['starts']) > ATT_LATE_AFTER_MS else 'present'
            method = 'qr' if str(body.get('via') or '') == 'qr' else 'code'
            try:
                conn.execute(
                    'INSERT INTO att_marks(session_id, user_id, status, method, lat, lng, distance_m, note, '
                    'marked_by, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    (srow['id'], user['id'], status, method, lat, lng, dist, '', None, now))
            except sqlite3.IntegrityError:
                # Bäsdeş sorag: UNIQUE(session_id, user_id) → ikinji gezek bellenilmeýär
                again = conn.execute('SELECT * FROM att_marks WHERE session_id = ? AND user_id = ?',
                                     (srow['id'], user['id'])).fetchone()
                return self._send_json(409, {'error': 'Eýýäm bellenildi',
                                             'mark': self._mark_payload(again)})
            self._upsert_attendance_row(conn, user['id'], srow, status, '', None, now)
            conn.commit()
            m = conn.execute('SELECT * FROM att_marks WHERE session_id = ? AND user_id = ?',
                             (srow['id'], user['id'])).fetchone()
        log_activity(user, 'attendance.checkin', 'att_session', srow['id'],
                     {'status': status, 'method': method, 'distance': dist, 'course': srow['course_title']},
                     self._ip())
        return self._send_json(201, {'ok': True, 'status': status, 'course': srow['course_title'],
                                     'mark': self._mark_payload(m)})

    # ---------- Merkezi hereket loglary we izin katalog ---
