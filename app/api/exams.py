"""Exam HTTP/WebSocket endpoint handlers."""

class ExamAPI:
    def api_exam_start(self):
        """Synagy başla: diňe okuwçylar üçin."""
        user = self._require_user()
        if not user:
            return
        if user.get('role') != 'student':
            return self._send_json(403, {'error': 'Synaglara diňe okuwçylar gatnaşyp biler'})
        body = self._read_json()
        if not isinstance(body, dict):
            return self._send_json(400, {'error': 'obýekt gerek'})
        key = str(body.get('id') or '').strip()
        code = re.sub(r'\D+', '', str(body.get('code') or ''))
        with db(immediate=True) as conn:
            if not rl_allow(conn, 'exam_u', user['id']):
                return self._send_json(429, {'error': 'Kän synag synanyşygy. Birazdan gaýtadan barlaň'})
            crow = conn.execute(
                "SELECT * FROM content WHERE kind = 'exam' AND (key = ? OR CAST(id AS TEXT) = ?)",
                (key, key)).fetchone()
            if not crow:
                return self._send_json(404, {'error': 'synag tapylmady'})
            item = row_content(crow)
            need = re.sub(r'\D+', '', str(item.get('code') or ''))
            if need and code != need:
                log_activity(user, 'exam.code_fail', 'exam', key, {}, self._ip())
                return self._send_json(403, {'error': 'Güvenlik kody nädogry'})
            bank = exam_bank(item)
            if not bank:
                return self._send_json(400, {'error': 'Synagda sorag ýok'})
            # Tötel: soraglaryň we her soragyň jogaplarynyň tertibi garşylaşdyrylýar
            rnd = secrets.SystemRandom()
            order = list(range(len(bank)))
            rnd.shuffle(order)
            stored = []
            for i in order:
                q = bank[i]
                opts = list(range(len(q['options'])))
                rnd.shuffle(opts)
                stored.append({'q': q['q'], 'options': [q['options'][j] for j in opts],
                               'correct': opts.index(q['correct'])})
            try:
                minutes = max(1, min(180, int(item.get('minutes') or 20)))
            except (TypeError, ValueError):
                minutes = 20
            now = now_ms()
            # Bir synag üçin bir wagtda diňe bir açyk synag sessiýasy bolýar:
            # köne açyk synanyşyklar ýatyrylýar (täze sessiýa başlamak bilen
            # jogap gözlemek üçin "synag açyp taşlamak" usuly ýapylýar).
            conn.execute(
                "UPDATE exam_attempts SET status = 'abandoned' "
                "WHERE user_id = ? AND exam_key = ? AND status = 'open'",
                (user['id'], str(item.get('id') or key)))
            mode = exam_mode(item)
            cur = conn.execute(
                'INSERT INTO exam_attempts(user_id, exam_key, exam_title, started, ends, order_json, answers_json, '
                'status, total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (user['id'], str(item.get('id') or key), str(item.get('title') or ''), now, now + minutes * 60000,
                 json.dumps(stored, ensure_ascii=False), '{}', 'open', len(stored)))
            conn.commit()
            aid = cur.lastrowid
        log_activity(user, 'exam.start', 'exam', str(item.get('id') or key), {'attempt': aid}, self._ip())
        return self._send_json(200, {
            'ok': True, 'attemptId': aid, 'ends': now + minutes * 60000, 'minutes': minutes,
            'total': len(stored), 'mode': mode,
            'questions': [{'i': i, 'q': q['q'], 'options': q['options']} for i, q in enumerate(stored)]})


    def _exam_is_formal(self, conn, attempt_row):
        """Synag sessiýasynyň resmi (formal) tertipdemi?"""
        crow = conn.execute("SELECT data FROM content WHERE kind = 'exam' AND (key = ? OR CAST(id AS TEXT) = ?)",
                            (str(attempt_row['exam_key']), str(attempt_row['exam_key']))).fetchone()
        if not crow:
            return False
        try:
            item = json.loads(crow['data'])
        except Exception:
            item = {}
        return exam_mode(item) == 'formal'


    def api_exam_answer(self, aid):
        """Bir soraga jogap: diňe okuwçylar üçin."""
        user = self._require_user()
        if not user:
            return
        if user.get('role') != 'student':
            return self._send_json(403, {'error': 'Synaglara diňe okuwçylar gatnaşyp biler'})
        body = self._read_json()
        if not isinstance(body, dict):
            return self._send_json(400, {'error': 'obýekt gerek'})
        with db(immediate=True) as conn:
            at = conn.execute('SELECT * FROM exam_attempts WHERE id = ?', (aid,)).fetchone()
            if not at or int(at['user_id']) != int(user['id']):
                return self._send_json(404, {'error': 'synag tapylmady'})
            if at['status'] != 'open':
                return self._send_json(400, {'error': 'Synag gutardy'})
            now = now_ms()
            if now > int(at['ends']) + EXAM_GRACE_MS:
                conn.execute("UPDATE exam_attempts SET status = 'expired' WHERE id = ?", (aid,))
                conn.commit()
                return self._send_json(400, {'error': 'Synagyň wagty gutardy'})
            try:
                idx = int(body.get('index'))
                opt = int(body.get('option'))
            except (TypeError, ValueError):
                return self._send_json(400, {'error': 'nädogry jogap'})
            try:
                order = json.loads(at['order_json'] or '[]')
            except Exception:
                order = []
            if idx < 0 or idx >= len(order):
                return self._send_json(400, {'error': 'nädogry sorag'})
            answers = _json_or_empty(at['answers_json'])
            formal = self._exam_is_formal(conn, at)
            if str(idx) in answers:
                if formal:
                    return self._send_json(409, {'error': 'Bu soraga jogap berlendi'})
                return self._send_json(409, {'error': 'Bu soraga jogap berlenedi', 'result': answers[str(idx)]})
            q = order[idx]
            correct_idx = int(q.get('correct') or 0)
            if opt < 0 or opt >= len(q.get('options') or []):
                return self._send_json(400, {'error': 'nädogry jogap'})
            res = {'correct': opt == correct_idx, 'correctIndex': correct_idx}
            answers[str(idx)] = res
            conn.execute('UPDATE exam_attempts SET answers_json = ? WHERE id = ?',
                         (json.dumps(answers, ensure_ascii=False), aid))
            conn.commit()
        if formal:
            # Resmi synag: netije diňe synag gutarandan soň (finish) berilýär
            return self._send_json(200, {'ok': True, 'saved': True, 'formal': True})
        return self._send_json(200, dict({'ok': True}, **res))


    def api_exam_finish(self, aid):
        """Synagy tamamla: diňe okuwçylar üçin."""
        user = self._require_user()
        if not user:
            return
        if user.get('role') != 'student':
            return self._send_json(403, {'error': 'Synaglara diňe okuwçylar gatnaşyp biler'})
        with db(immediate=True) as conn:
            at = conn.execute('SELECT * FROM exam_attempts WHERE id = ?', (aid,)).fetchone()
            if not at or int(at['user_id']) != int(user['id']):
                return self._send_json(404, {'error': 'synag tapylmady'})
            if at['status'] == 'done':
                # Idempotentlik: ikinji gezek tamamlamak täze XP bermeýär
                return self._send_json(200, {'ok': True, 'already': True, 'score': int(at['score']),
                                             'total': int(at['total']), 'xp': int(at['xp']),
                                             'xpTotal': xp_total(conn, user['id'])})
            if at['status'] != 'open':
                return self._send_json(400, {'error': 'Bu synag sessiýasy ýapyldy'})
            now = now_ms()
            if now > int(at['ends']) + EXAM_GRACE_MS:
                # Möhleti geçen synag tamamlanmaýar we XP berilmeýär (serwer wagty)
                conn.execute("UPDATE exam_attempts SET status = 'expired' WHERE id = ?", (aid,))
                conn.commit()
                return self._send_json(400, {'error': 'Synagyň wagty gutardy'})
            try:
                order = json.loads(at['order_json'] or '[]')
            except Exception:
                order = []
            answers = _json_or_empty(at['answers_json'])
            total = len(order)
            score = sum(1 for v in answers.values() if isinstance(v, dict) and v.get('correct'))
            prev_best = conn.execute(
                "SELECT COALESCE(MAX(score), 0) AS b FROM exam_attempts WHERE user_id = ? AND exam_key = ? "
                "AND status = 'done' AND id <> ?", (user['id'], at['exam_key'], aid)).fetchone()['b'] or 0
            gained = max(0, score - int(prev_best)) * XP_AMOUNTS['exam']
            xp_awarded = 0
            if gained > 0 and xp_insert(conn, user['id'], 'exam:%d' % aid, 'exam', gained, at['exam_key']):
                xp_awarded = gained
            conn.execute(
                "UPDATE exam_attempts SET status = 'done', score = ?, total = ?, xp = ?, finished = ? WHERE id = ?",
                (score, total, xp_awarded, now_ms(), aid))
            conn.commit()
            xp_t = xp_total(conn, user['id'])
            best = max(int(prev_best), score)
            plays = conn.execute(
                "SELECT COUNT(*) AS n FROM exam_attempts WHERE user_id = ? AND exam_key = ? AND status = 'done'",
                (user['id'], at['exam_key'])).fetchone()['n']
            exam_key = at['exam_key']
        log_activity(user, 'exam.finish', 'exam', exam_key,
                     {'score': score, 'total': total, 'xp': xp_awarded}, self._ip())
        review = []
        for i, q in enumerate(order):
            a = answers.get(str(i)) if isinstance(answers.get(str(i)), dict) else {}
            review.append({'i': i, 'answered': str(i) in answers,
                           'correct': bool(a.get('correct')),
                           'correctIndex': int(q.get('correct') or 0)})
        return self._send_json(200, {'ok': True, 'score': score, 'total': total, 'xp': xp_awarded,
                                     'best': best, 'plays': int(plays), 'xpTotal': xp_t,
                                     'gained': gained, 'review': review})

    # ---------- XP geçmişi, reýting we admin gözegçiligi ----------

    def api_xp_history(self):
        user = self._require_user()
        if not user:
            return
        if user.get('role') != 'student':
            return self._send_json(403, {'error': 'XP maglumatlary diňe okuwçylar üçin'})
        with db() as conn:
            rows = conn.execute('SELECT * FROM xp_events WHERE user_id = ? ORDER BY id DESC LIMIT 200',
                                (user['id'],)).fetchall()
            total = xp_total(conn, user['id'])
        return self._send_json(200, {'ok': True, 'total': total, 'events': [
            {'id': r['id'], 'eventId': r['event_id'], 'kind': r['kind'], 'amount': r['amount'],
             'entity': r['entity'], 'created': r['created']} for r in rows]})


    def api_admin_xp(self, parsed):
        user = self._require_perm('logs.view')
        if not user:
            return
        q = parse_qs(parsed.query)
        email = str((q.get('email') or [''])[0]).strip().lower()
        with db() as conn:
            if email:
                rows = conn.execute(
                    'SELECT x.*, u.email AS email, u.name AS uname FROM xp_events x JOIN users u ON u.id = x.user_id '
                    'WHERE lower(u.email) = ? ORDER BY x.id DESC LIMIT 300', (email,)).fetchall()
            else:
                rows = conn.execute(
                    'SELECT x.*, u.email AS email, u.name AS uname FROM xp_events x JOIN users u ON u.id = x.user_id '
                    'ORDER BY x.id DESC LIMIT 300').fetchall()
        return self._send_json(200, {'ok': True, 'events': [
            {'id': r['id'], 'eventId': r['event_id'], 'userId': r['user_id'], 'email': r['email'],
             'name': r['uname'], 'kind': r['kind'], 'amount': r['amount'], 'entity': r['entity'],
             'created': r['created']} for r in rows]})


    def api_ranking(self):
        """Okuwçylaryň hakyky XP boýunça tertibi (xp_events esasynda)."""
        user = self._require_user()
        if not user:
            return
        if user.get('role') != 'student':
            return self._send_json(403, {'error': 'Okuwçy reýtingi diňe okuwçylar üçin'})
        with db() as conn:
            rows = conn.execute(
                "SELECT u.id, u.name, COALESCE(SUM(x.amount), 0) AS xp FROM users u "
                "LEFT JOIN xp_events x ON x.user_id = u.id WHERE u.role = 'student' "
                "GROUP BY u.id ORDER BY xp DESC, u.id LIMIT 500").fetchall()
            place, mine = 0, xp_total(conn, user['id'])
            for i, r in enumerate(rows):
                if int(r['id']) == int(user['id']):
                    place = i + 1
                    mine = int(r['xp'])
                    break
            if not place:
                place = len(rows) + 1
            top = [{'name': r['name'], 'xp': int(r['xp'])} for r in rows[:10]]
        return self._send_json(200, {'ok': True, 'place': place, 'xp': mine, 'total': len(rows), 'top': top})


    def api_profile(self):
        user = self._require_user()
        if not user:
            return
        body = self._read_json()
        if not isinstance(body, dict):
            return self._send_json(400, {'error': 'obýekt gerek'})
        name = str(body.get('name', '')).strip()[:60]
        if len(name) < 2:
            return self._send_json(400, {'error': 'at azyndan 2 nyşan bolmaly'})
        with db() as conn:
            conn.execute('UPDATE users SET name = ? WHERE id = ?', (name, user['id']))
            conn.commit()
        user['name'] = name
        log_activity(user, 'profile.update', 'user', user['email'], {'name': name},
                     self._client_ip())
        return self._send_json(200, {'ok': True, 'user': row_user(user)})

    # ---------- Ýönetim: ulanyjylar we access code-lar ----------
