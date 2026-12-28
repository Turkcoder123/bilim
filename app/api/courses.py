"""Course HTTP/WebSocket endpoint handlers."""

class CourseAPI:
    def api_courses(self):
        with db() as conn:
            return self._send_json(200, {'courses': content_list(conn, 'course')})


    def api_course_teachers(self):
        user = self._content_staff('course')
        if not user:
            return
        with db() as conn:
            if user['role'] == 'teacher':
                rows = conn.execute("SELECT id, name, email FROM users WHERE id = ? AND role = 'teacher'",
                                    (user['id'],)).fetchall()
            else:
                rows = conn.execute("SELECT id, name, email FROM users WHERE role = 'teacher' ORDER BY name, id").fetchall()
        return self._send_json(200, {'teachers': [dict(id=int(r['id']), name=r['name'], email=r['email']) for r in rows]})


    def api_course_create(self):
        user = self._content_staff('course')
        if not user:
            return
        if user['role'] not in STAFF_ROLES:
            return self._send_json(403, {'error': 'diňe mugallymlar we ýönetim kurs döredip biler'})
        body = self._read_json()
        title = str(body.get('title', '')).strip()
        code = (str(body.get('code', 'NEW')).strip().upper() or 'NEW')[:4]
        level = str(body.get('level', 'Başlangyç')).strip()
        try:
            modules = int(body.get('modules', 5))
            duration_months = int(body.get('durationMonths', 1))
            raw_start = str(body.get('startAt') or ((str(body.get('startDate') or datetime.date.today().isoformat())) + 'T09:00'))
            start_at = datetime.datetime.fromisoformat(raw_start)
            start_date = start_at.date()
        except (TypeError, ValueError):
            return self._send_json(400, {'error': 'Kurs senesi ýa-da dowamlylygy nädogry'})
        if len(title) < 3 or not (1 <= modules <= 12) or not (1 <= duration_months <= 36):
            return self._send_json(400, {'error': 'ady, modul sanyny (1–12) we dowamlylygy (1–36 aý) barlaň'})
        # Bitiş güni: başlangyç senesine N aý goşup, bir gün aýyrýarys.
        month_index = start_date.month - 1 + duration_months
        end_year = start_date.year + month_index // 12
        end_month = month_index % 12 + 1
        end_day = min(start_date.day, calendar.monthrange(end_year, end_month)[1])
        end_date = datetime.date(end_year, end_month, end_day)
        end_at = start_at.replace(year=end_year, month=end_month, day=end_day)
        try:
            assigned_id = int(body.get('teacherId') or user['id'])
        except (TypeError, ValueError):
            return self._send_json(400, {'error': 'Mugallym saýlawy nädogry'})
        if user['role'] == 'teacher' and assigned_id != int(user['id']):
            return self._send_json(403, {'error': 'Mugallym diňe özüni belläp biler'})
        with db() as conn:
            teacher = conn.execute("SELECT id, name FROM users WHERE id = ? AND role = 'teacher'",
                                   (assigned_id,)).fetchone()
        if not teacher:
            return self._send_json(400, {'error': 'Saýlanan mugallym tapylmady'})
        cid = 'c-' + secrets.token_hex(4)
        data = {'id': cid, 'code': code, 'cat': 'own', 'catName': 'Mugallym döreden', 'catCode': code,
                'title': title, 'sub': '(Mugallym kursy)', 'band': '', 'level': level, 'modules': modules,
                'fig': 'book', 'lead': str(body.get('lead', '') or ''), 'text': str(body.get('text', '') or ''),
                'what': [], 'teachers': [teacher['name']], 'teacherIds': [int(teacher['id'])],
                'startDate': start_date.isoformat(), 'startAt': start_at.isoformat(timespec='minutes'),
                'durationMonths': duration_months, 'endDate': end_date.isoformat(),
                'endAt': end_at.isoformat(timespec='minutes'), 'byName': user['name'], 'authorId': user['id']}
        with db() as conn:
            row, err = save_content(conn, 'course', data,
                                    owner={'id': user['id'], 'name': user['name'], 'role': user['role']})
            if row and int(teacher['id']) != int(user['id']):
                conn.execute('INSERT OR IGNORE INTO content_shares(content_id, user_id, can_edit, created_by, created) '
                             'VALUES (?, ?, 1, ?, ?)', (row['id'], teacher['id'], user['id'], now_ms()))
                conn.commit()
        if err:
            return self._send_json(400, {'error': err})
        log_activity(user, 'content.create', 'course', row['id'], {'title': title},
                     self._client_ip())
        return self._send_json(201, {'course': row_content(row)})


    def api_course_delete(self, cid):
        user = self._require_user()
        if not user:
            return
        if user['role'] not in STAFF_ROLES:
            return self._send_json(403, {'error': 'rugsat ýok'})
        with db() as conn:
            row = conn.execute(
                "SELECT * FROM content WHERE kind = 'course' AND (key = ? OR CAST(id AS TEXT) = ?)",
                (cid, cid)).fetchone()
            if not row:
                return self._send_json(404, {'error': 'kurs tapylmady'})
            if not content_can_edit(conn, user, row):
                return self._send_json(403, {'error': 'Diňe eýesi ýa-da paýlaşylan mugallym pozup biler'})
            cleanup_content_refs(conn, row)
            conn.execute('DELETE FROM content WHERE id = ?', (row['id'],))
            conn.commit()
        log_activity(user, 'content.delete', 'course', row['id'], {'title': row['title']},
                     self._client_ip())
        return self._send_json(200, {'ok': True})


    def api_events(self):
        with db() as conn:
            return self._send_json(200, {'events': content_list(conn, 'event')})


    def api_event_create(self):
        user = self._content_staff('event')
        if not user:
            return
        if user['role'] not in STAFF_ROLES:
            return self._send_json(403, {'error': 'diňe mugallymlar we ýönetim çäre döredip biler'})
        body = self._read_json()
        title = str(body.get('title', '')).strip()
        date = str(body.get('date', '')).strip()
        svg = str(body.get('svg', '') or '')
        if len(title) < 3 or len(date) < 3:
            return self._send_json(400, {'error': 'ady we senäni barlaň'})
        eid = 'e-' + secrets.token_hex(4)
        data = {'id': eid, 'title': title, 'date': date, 'time': '', 'place': '', 'lead': '',
                'summary': [], 'what': [], 'svg': svg, 'byName': user['name'], 'authorId': user['id']}
        with db() as conn:
            row, err = save_content(conn, 'event', data,
                                    owner={'id': user['id'], 'name': user['name'], 'role': user['role']})
        if err:
            return self._send_json(400, {'error': err})
        log_activity(user, 'content.create', 'event', row['id'], {'title': title},
                     self._client_ip())
        return self._send_json(201, {'event': row_content(row)})


    def api_event_delete(self, eid):
        user = self._require_user()
        if not user:
            return
        if user['role'] not in STAFF_ROLES:
            return self._send_json(403, {'error': 'rugsat ýok'})
        with db() as conn:
            row = conn.execute(
                "SELECT * FROM content WHERE kind = 'event' AND (key = ? OR CAST(id AS TEXT) = ?)",
                (eid, eid)).fetchone()
            if not row:
                return self._send_json(404, {'error': 'çäre tapylmady'})
            if not content_can_edit(conn, user, row):
                return self._send_json(403, {'error': 'Diňe eýesi ýa-da paýlaşylan mugallym pozup biler'})
            cleanup_content_refs(conn, row)
            conn.execute('DELETE FROM content WHERE id = ?', (row['id'],))
            conn.commit()
        log_activity(user, 'content.delete', 'event', row['id'], {'title': row['title']},
                     self._client_ip())
        return self._send_json(200, {'ok': True})


    def api_rooms(self):
        user = self._user()
        with db() as conn:
            counts = {r['room']: r['n'] for r in conn.execute(
                'SELECT room, COUNT(*) AS n FROM room_members GROUP BY room').fetchall()}
            mine = set()
            if user:
                mine = {r['room'] for r in conn.execute(
                    'SELECT room FROM room_members WHERE user_id = ?', (user['id'],)).fetchall()}
        with WS_LOCK:
            online = {room: len(clients) for room, clients in ROOM_CLIENTS.items()}
        rooms = [{'name': name, 'members': base + counts.get(name, 0),
                  'joined': name in mine, 'online': online.get(name, 0)}
                 for name, base in content_rooms().items()]
        return self._send_json(200, {'rooms': rooms})

    # ---------- Ösüş hadysalary (XP diňe serwer tarapyndan berilýär) ----------

    def api_progress_start(self):
        """Hereket sessiýasyny başladýar (`sid`) — XP şol sessiýa bilen tassyk edilýär."""
        user = self._require_user()
        if not user:
            return
        if user.get('role') != 'student':
            return self._send_json(403, {'error': 'XP we okuw ösüşi diňe okuwçylar üçin'})
        body = self._read_json()
        with db(immediate=True) as conn:
            status, payload = progress_svc.start(conn, user['id'], body)
        return self._send_json(status, payload)


    def api_progress_complete(self):
        """Hereket gutardy → serwer barlaýar we XP ýazýar (idempotent)."""
        user = self._require_user()
        if not user:
            return
        if user.get('role') != 'student':
            return self._send_json(403, {'error': 'XP we okuw ösüşi diňe okuwçylar üçin'})
        body = self._read_json()
        with db(immediate=True) as conn:
            status, payload = progress_svc.complete(conn, user, body)
        if status == 200 and payload.get('awarded'):
            log_activity(user, 'xp.award', 'xp', payload.get('kind', ''),
                         {'awarded': payload.get('awarded'), 'xp': payload.get('xp')}, self._client_ip())
        return self._send_json(status, payload)


    def api_ws_ticket(self):
        """WebSocket üçin bir gezeklik, gysga ömürli bilet berýär."""
        user = self._require_user()
        if not user:
            return
        with db() as conn:
            if not rl_allow(conn, 'ws_ticket', user['id']):
                return self._send_json(429, {'error': 'Kän synanyşyk. Biraz wagt geçip synanyşyň'})
            ticket, expires = ws_tickets.issue(conn, user['id'], cfg.WS_TICKET_TTL_SEC * 1000)
        return self._send_json(200, {'ok': True, 'ticket': ticket, 'expires': expires,
                                     'ttl': cfg.WS_TICKET_TTL_SEC})


    def api_room_messages(self, parsed):
        """Otag habarlaryny sahypalap bermek (köne taryh üçin; WS diňe soňky 60-y berýär)."""
        user = self._require_user()
        if not user:
            return
        q = parse_qs(parsed.query)
        room = str((q.get('room') or [''])[0]).strip()
        if room not in content_rooms():
            return self._send_json(400, {'error': 'näbelli otag'})
        try:
            limit = max(1, min(100, int((q.get('limit') or ['40'])[0])))
        except ValueError:
            limit = 40
        try:
            before = int((q.get('before') or ['0'])[0] or 0)
        except ValueError:
            before = 0
        with db() as conn:
            if before > 0:
                rows = conn.execute(
                    'SELECT id, user_id, name, text, ts, kind, meta FROM messages '
                    'WHERE room = ? AND id < ? ORDER BY id DESC LIMIT ?', (room, before, limit)).fetchall()
            else:
                rows = conn.execute(
                    'SELECT id, user_id, name, text, ts, kind, meta FROM messages '
                    'WHERE room = ? ORDER BY id DESC LIMIT ?', (room, limit)).fetchall()
        messages = [_row_message(r) for r in reversed(rows)]
        return self._send_json(200, {'ok': True, 'room': room, 'messages': messages,
                                     'more': len(messages) >= limit,
                                     'oldest': messages[0]['id'] if messages else 0})


    def api_room_member(self, join):
        user = self._require_user()
        if not user:
            return
        body = self._read_json()
        room = str(body.get('room', '')).strip()
        if room not in content_rooms():
            return self._send_json(400, {'error': 'näbelli otag'})
        with db() as conn:
            if join:
                conn.execute('INSERT OR IGNORE INTO room_members(user_id, room, created) VALUES (?, ?, ?)',
                             (user['id'], room, now_ms()))
            else:
                conn.execute('DELETE FROM room_members WHERE user_id = ? AND room = ?', (user['id'], room))
            conn.commit()
        log_activity(user, 'room.join' if join else 'room.leave', 'room', room, {},
                     self._client_ip())
        return self._send_json(200, {'ok': True, 'joined': join})

    # ---------- Ýoklama (gatnaşyk) ----------
