"""Auth HTTP/WebSocket endpoint handlers."""

class AuthAPI:
    def _user_name(self, email):
        name = email.split('@')[0]
        return name[:1].upper() + name[1:]


    def api_auth(self):
        """1-nji ädim: ID/e-poçta + parol (+ access code) → e-poçta kody iber.

        - `identifier`: e-poçta ýa-da ulanyjy ID-si (2026xxxxxx / xxxxxx)
        - `role`: student | teacher | admin
        - okuwçy kodsuz hasap açyp bilýär; mugallym/ýönetim üçin access code hökman
        - owner diňe serwerdäki BILIM_OWNER_EMAIL hasaby (kod gerek däl)
        """
        body = self._read_json()
        ident = str(body.get('identifier', body.get('email', ''))).strip()
        password = str(body.get('password', ''))
        role = body.get('role') if body.get('role') in ('student', 'teacher', 'admin') else 'student'
        access_raw = str(body.get('accessCode', '') or '').strip()
        if len(password) < 4:
            return self._send_json(400, {'error': 'maglumatlar nädogry'})

        pending_rehash = None
        with db() as conn:
            row = None
            if re.match(r'^\d{6,10}$', ident):
                row = conn.execute('SELECT * FROM users WHERE code = ?', (ident,)).fetchone()
                if not row:
                    return self._send_json(404, {'error': 'Bu ID bilen hasap tapylmady'})
                email = row['email']
            else:
                email = ident.lower()
                if not re.match(r'^[^@\s]+@[^@\s]+\.[^@\s]{2,}$', email):
                    return self._send_json(400, {'error': 'maglumatlar nädogry'})
                row = conn.execute('SELECT * FROM users WHERE email = ?', (email,)).fetchone()

            is_owner = email in OWNER_EMAILS
            ip_rl = self._client_ip()
            # Atomik çäklendirme: her synanyşyk hasaba alynýar; diňe üstünlikli
            # bolanda yzyna alynýar (aşakda `rl_release`).
            if not rl_allow(conn, 'login_ip', ip_rl) or not rl_allow(conn, 'login_pw', email):
                return self._send_json(429, {'error': 'Köp nädogry synanyşyk. 10 minutdan soň synanyşyň'})
            # Access code diňe täze hasap döredilende barlanýar. Bar bolan
            # hasabyň roly DB-den alynýar; girişde saýlanan rol hem-de kod täsir etmeýär.
            code_row = None
            if row is None and access_raw:
                code_row, cerr = find_access_code(conn, access_raw)
                if cerr:
                    return self._send_json(400, {'error': cerr})
                if not is_owner and code_row['role'] != role:
                    return self._send_json(400, {
                        'error': 'Code başga rol üçin: ' + ROLE_NAMES.get(code_row['role'], code_row['role'])})
            final_role = ('owner' if is_owner else row['role']) if row is not None else (
                'owner' if is_owner else (code_row['role'] if code_row else role))

            if row is not None:
                if not verify_password(password, row['salt'], row['hash']):
                    applog.warn('auth.fail', reason='bad_password', ip=ip_rl)
                    return self._send_json(401, {'error': 'parol nädogry'})
                # Bar bolan hasabyň roluny hiç haçan forma meýdanyndan üýtgetme.
            else:
                if final_role != 'student' and not is_owner and code_row is None:
                    return self._send_json(403, {'error': 'Täze mugallym/ýönetim hasaby üçin access code gerek'})
                pw_problem = pwhash.password_problem(password, cfg.PASSWORD_MIN_LEN)
                if pw_problem:
                    # Parol syýasaty boýunça ret = hüjüm däl -> synanyşyk hasaba alynmaýar
                    rl_release(conn, 'login_pw', email)
                    rl_release(conn, 'login_ip', ip_rl)
                    return self._send_json(400, {'error': pw_problem})

            pending = None
            if row is None:
                # Hasap heniz döredilmedik: parol we rol e-poçta kody tassyklandan soň dörediler
                salt, digest = hash_password(password)
                pending = {'role': final_role, 'salt': salt, 'hash': digest}
            elif password_needs_rehash(row['hash']):
                # Açarsyz migrasiýa: hashyň parametrleri köne bolsa soň täzelenýär
                pending_rehash = row['id']
            else:
                pending_rehash = None
            # Şu ýere ýetdik = parol we rol barlaglary geçdi -> bellik yzyna alynýar
            rl_release(conn, 'login_pw', email)
            rl_release(conn, 'login_ip', ip_rl)

        if pending_rehash:
            # Parol dogry tassyklandy — hashyň parametrlerini açarsyz täzeläp goýýarys
            upgrade_password_hash(pending_rehash, password)

        # Bar bolan hasapda parol eýýäm dogry tassyklandy. E-poçta kody diňe
        # täze hasap açylanda gerek; her girişde SMTP garaşmasyny döretmeýäris.
        if row is not None:
            with db() as conn:
                if row['role'] != final_role and is_owner:
                    conn.execute('UPDATE users SET role = ? WHERE id = ?', (final_role, row['id']))
                    conn.commit()
                    row = conn.execute('SELECT * FROM users WHERE id = ?', (row['id'],)).fetchone()
                row = ensure_user_code(conn, row)
            token = new_session(row['id'])
            log_activity(row_user(row), 'auth.login', 'user', row['email'],
                         {'created': False, 'code': 'password'}, self._client_ip())
            return self._send_json(200, {
                'token': token, 'created': False,
                'user': row_user(row), 'data': load_progress(row['id']),
            })

        if not MAIL_ENABLED:
            # SMTP sazlanmadyk — köne usul: kod soramazdan oturum açylýar
            with db() as conn:
                created = False
                if pending is not None:
                    cur = conn.execute(
                        'INSERT INTO users(email, name, role, salt, hash, created, code) VALUES (?, ?, ?, ?, ?, ?, ?)',
                        (email, self._user_name(email), pending['role'], pending['salt'], pending['hash'], now_ms(),
                         gen_user_code(conn, pending['role'])))
                    conn.commit()
                    row = conn.execute('SELECT * FROM users WHERE id = ?', (cur.lastrowid,)).fetchone()
                    created = True
                else:
                    if row['role'] != final_role and is_owner:
                        conn.execute('UPDATE users SET role = ? WHERE id = ?', (final_role, row['id']))
                        conn.commit()
                        row = conn.execute('SELECT * FROM users WHERE id = ?', (row['id'],)).fetchone()
                    row = ensure_user_code(conn, row)
                if code_row is not None:
                    if not consume_access_code(conn, code_row['code_hash']):
                        return self._send_json(409, {'error': 'Kodyň ulanyş haky gutardy'})
                    apply_course_code(conn, row, code_row)
                    row = apply_code_perms(conn, row, code_row)
                    apply_code_shares(conn, row, code_row)
            token = new_session(row['id'])
            log_activity(row_user(row), 'auth.login', 'user', row['email'],
                         {'created': created, 'code': 'direct'},
                         self._client_ip())
            return self._send_json(200, {
                'token': token, 'created': created,
                'user': row_user(row), 'data': load_progress(row['id']),
            })

        code, err = issue_login_code(
            email,
            role=final_role,
            pw_salt=pending['salt'] if pending else None,
            pw_hash=pending['hash'] if pending else None,
            access_code=('id:%d' % code_row['id']) if code_row is not None else None,
        )
        if err:
            return self._send_json(429, {'error': err})
        log_activity({'email': email, 'role': final_role}, 'auth.code', 'user', email,
                     {'created': pending is not None, 'role': final_role},
                     self._client_ip())

        if MAIL_CFG['dev']:
            return self._send_json(200, {'ok': True, 'needCode': True, 'email': email, 'dev': True,
                                         'devCode': code, 'created': pending is not None})

        try:
            send_mail_code(email, code)
        except Exception as exc:  # noqa: BLE001
            sys.stderr.write('mail error: %s\n' % exc)
            return self._send_json(502, {'error': 'Hat iberilmedi. Azdan soň synanyşyň.'})
        return self._send_json(200, {'ok': True, 'needCode': True, 'email': email, 'created': pending is not None})


    def api_auth_access(self):
        """Access code-yň önizlemesi (rol, kalan ulanyş, galan minut)."""
        body = self._read_json()
        with db() as conn:
            ip = self._client_ip()
            if not rl_allow(conn, 'access_ip', ip):
                return self._send_json(429, {'error': 'Köp synanyşyk. Biraz wagt geçip synanyşyň'})
            row, err = find_access_code(conn, body.get('code', ''))
            if err:
                return self._send_json(400, {'error': err})
        info = row_access_code(row, plain=code_svc.normalize_access_code(body.get('code', '')))
        return self._send_json(200, {
            'ok': True, 'code': info['code'], 'role': info['role'],
            'usesLeft': info['usesLeft'], 'minutesLeft': info['minutesLeft'],
            'perms': info['perms']})


    def api_auth_verify(self):
        """2-nji ädim: e-poçtadan gelen 6 sanly kod bilen oturum aç."""
        body = self._read_json()
        email = str(body.get('email', '')).strip().lower()
        code = re.sub(r'\D+', '', str(body.get('code', '')))
        if not email or len(code) < 4:
            return self._send_json(400, {'error': 'e-poçta we kod gerek'})
        now = now_ms()
        with db() as conn:
            if not rl_allow(conn, 'verify_ip', self._client_ip()):
                return self._send_json(429, {'error': 'Köp synanyşyk. Biraz wagt geçip synanyşyň'})
            row = conn.execute('SELECT * FROM email_codes WHERE email = ?', (email,)).fetchone()
        if not row:
            return self._send_json(400, {'error': 'Kod tapylmady. Täzeden giriş ediň.'})
        if int(row['expires']) < now:
            drop_login_code(email)
            return self._send_json(400, {'error': 'Koduň wagty gutardy. Kody täzeden iberiň.'})
        if int(row['attempts']) >= CODE_MAX_ATTEMPTS:
            drop_login_code(email)
            return self._send_json(429, {'error': 'Köp nädogry synanyşyk. Täzeden giriş ediň.'})
        if not hmac.compare_digest(_code_digest(code, row['salt']), row['code_hash']):
            with db() as conn:
                conn.execute('UPDATE email_codes SET attempts = attempts + 1 WHERE email = ?', (email,))
                conn.commit()
            applog.warn('auth.fail', reason='bad_code', ip=self._client_ip())
            left = CODE_MAX_ATTEMPTS - (int(row['attempts']) + 1)
            return self._send_json(401, {'error': 'Kod nädogry. Galan synanyşyk: %d' % left})

        created = False
        # Bäsdeşlik: şol bir kod bilen iki sorag bir wagtyň özünde gelip bilýär.
        # BEGIN IMMEDIATE + kodyň täzeden barlagy → kod diňe bir gezek işleýär.
        with db(immediate=True) as conn:
            again = conn.execute('SELECT attempts FROM email_codes WHERE email = ?', (email,)).fetchone()
            if not again:
                return self._send_json(409, {'error': 'Kod eýýäm ulanyldy. Täzeden giriş ediň.'})
            user = conn.execute('SELECT * FROM users WHERE email = ?', (email,)).fetchone()
            final_role = 'owner' if email in OWNER_EMAILS else (row['role'] or 'student')
            if not user:
                if not row['pw_hash']:
                    return self._send_json(400, {'error': 'Hasap tapylmady'})
                cur = conn.execute(
                    'INSERT INTO users(email, name, role, salt, hash, created, code) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    (email, self._user_name(email), final_role, row['pw_salt'], row['pw_hash'], now_ms(),
                     gen_user_code(conn, final_role)))
                conn.commit()
                user = conn.execute('SELECT * FROM users WHERE id = ?', (cur.lastrowid,)).fetchone()
                created = True
            else:
                sets, vals = [], []
                if user['role'] != 'owner' and user['role'] != final_role:
                    sets.append('role = ?')
                    vals.append(final_role)
                if not (user['code'] if 'code' in user.keys() else ''):
                    sets.append('code = ?')
                    vals.append(gen_user_code(conn, final_role if final_role != 'owner' else user['role']))
                if sets:
                    vals.append(user['id'])
                    conn.execute('UPDATE users SET ' + ', '.join(sets) + ' WHERE id = ?', vals)
                    conn.commit()
                    user = conn.execute('SELECT * FROM users WHERE id = ?', (user['id'],)).fetchone()
            if row['access_code']:
                crow = _access_code_by_ref(conn, row['access_code'])
                if crow is not None:
                    if not consume_access_code(conn, crow['code_hash']):
                        conn.execute('DELETE FROM email_codes WHERE email = ?', (email,))
                        conn.commit()
                        return self._send_json(409, {'error': 'Kodyň ulanyş haky gutardy. Täzeden giriş ediň.'})
                    apply_course_code(conn, user, crow)
                    user = apply_code_perms(conn, user, crow)
                    apply_code_shares(conn, user, crow)
            conn.execute('DELETE FROM email_codes WHERE email = ?', (email,))
            conn.commit()
        token = new_session(user['id'])
        log_activity(row_user(user), 'auth.login', 'user', user['email'],
                     {'created': created, 'role': user['role']},
                     self._client_ip())
        return self._send_json(200, {
            'token': token, 'created': created,
            'user': row_user(user), 'data': load_progress(user['id']),
        })


    def api_auth_code(self):
        """Tassyklaýyş kodyny täzeden ibermek."""
        body = self._read_json()
        email = str(body.get('email', '')).strip().lower()
        with db() as conn:
            if not rl_allow(conn, 'code_ip', self._client_ip()):
                return self._send_json(429, {'error': 'Köp synanyşyk. Biraz wagt geçip synanyşyň'})
            row = conn.execute('SELECT email FROM email_codes WHERE email = ?', (email,)).fetchone()
        if not row:
            return self._send_json(400, {'error': 'Işjeň giriş tapylmady. Täzeden giriş ediň.'})
        code, err = issue_login_code(email, resend=True)
        if err:
            return self._send_json(429, {'error': err})
        if MAIL_CFG['dev']:
            return self._send_json(200, {'ok': True, 'dev': True, 'devCode': code})
        try:
            send_mail_code(email, code)
        except Exception as exc:  # noqa: BLE001
            sys.stderr.write('mail error: %s\n' % exc)
            return self._send_json(502, {'error': 'Hat iberilmedi. Azdan soň synanyşyň.'})
        return self._send_json(200, {'ok': True, 'sent': True})

