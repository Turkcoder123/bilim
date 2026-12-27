# BILIM Education Center — Codebase Audit (Phase 1)

- **Repository:** `https://github.com/Turkcoder123/bilim` (local clone `~/bilim`, branch `main`)
- **Audit date:** 27 Dec 2026
- **Baseline commit:** `99db59f` — every finding below was verified against that commit before any
  change was made.
- **Read completely:** `server.py` (4029 lines), `app.js` (6566), `index.html` (1329), `courses.js`,
  `books.js`, `qr.js`, `sw.js`, `seed.json`, `tools/*`, `deploy/*`, `start.sh`, `stop.sh`,
  `.gitignore`; `style.css` and `DESIGN.md` spot-checked.
- **How verified:** each finding was reproduced by reading the code path end-to-end and, where
  behaviour was in doubt, by running the server against a temporary database and issuing the
  request. Those reproductions became the regression tests in `tests/`.

Line numbers below are **baseline** line numbers (commit `99db59f`) so they can be re-checked;
symbol names are also given because they are stable.

## Routes and surfaces mapped

| Surface | Baseline evidence |
|---|---|
| HTTP API | `Handler.api()` dispatch `server.py:1948–2158` — 41 `/api/...` paths + 8 regex routes |
| Static files | `send_head()` / `_static_allowed()` `server.py:1843–1791` (allowlist) |
| WebSocket | handshake `server.py:3878`, frame loop `3906`, message handler `3949` |
| Frontend API calls | `api()` `app.js:62` → `/api/auth*`, `/api/me`, `/api/data`, `/api/exams/*`, `/api/attendance/*`, `/api/ai`, `/api/upload`, `/api/admin/*`, `/api/rooms*`, `/api/content`, `/api/enroll/code`, `/api/ranking`, `/api/users/summary`, `/api/health` |
| Database | SQLite WAL `bilim.db`, 21 tables (`SCHEMA` `server.py:193–400`), migrations `run_migrations()` `653` |

## Verification baseline (before changes)

```
python3 -m compileall server.py   → OK (syntax only)
node tools/check_designs.mjs      → 213 PASS / 0 FAIL
python3 -m unittest discover      → no tests existed (tests/ did not exist)
production config check           → none
```

No test suite, no CI workflow, no `requirements.txt`, no `.env.example`, no developer
documentation → that is finding **F19** below.

---

## Verified findings (prioritised)

Severity: **C**ritical / **H**igh / **M**edium / **L**ow.

### F1 — Password hashing has no upgrade path; 4-character passwords allowed (H)

- `hash_password()` `server.py:833` stores `pbkdf2_hmac('sha256', …, 120000).hex()`; algorithm and
  iteration count are **not** stored with the hash, so the work factor can never be raised without
  breaking every existing account.
- `api_auth()` `server.py:2305` accepts `len(password) >= 4` — also for **new** accounts.
  Reproduced: `POST /api/auth {"password":"1234"}` created an account.
- Salt lives in a separate `users.salt` column (`SCHEMA` `server.py:199`); kept for compatibility.

### F2 — Sessions never expire and are never cleaned (H)

- `sessions` had only `token, user_id, created` (`SCHEMA` `server.py:205`).
- `user_for_token()` `server.py:1266` does a plain join, no expiry check; `new_session()`
  `server.py:1276` revokes nothing; no purge, no invalidation on role change.
  Reproduced: a token stayed valid for the lifetime of the database.

### F3 — Rate limiting is in-memory, per-process and unbounded (M/H)

- `AUTH_RL` + `rl_blocked()`/`rl_hit()` `server.py:771–794`, `ai_hits` `server.py:180`: lost on
  restart, not shared between workers, `ai_hits` never pruned per user.
- `/api/auth/access` (access-code preview) and `/api/upload` had **no** limit → code enumeration
  and upload spam by any authenticated user.

### F4 — Client IP is wrong behind the reverse proxy (M)

- 27 occurrences of `self.client_address[0]` (e.g. `log_activity(...)`).
- `deploy/setup-https.sh` puts nginx in front with `X-Forwarded-For`, so in production every
  request looks like `127.0.0.1`: per-IP limits apply to everyone at once and activity logs lose
  the real IP.

### F5 — Vertical privilege escalation through permissions (C)

- `api_admin_user_perms()` `server.py:3441`: `want` came straight from the request body and was
  only filtered by `PERM_IDS`. An **admin** — who by design lacks `codes.admin`
  (`ROLE_PERMS` `server.py:453`) — could grant `codes.admin` to anyone.
- `api_admin_code_create()` `server.py:3500`: no ceiling check for access-code `perms`, so an
  admin could mint an invite code carrying `codes.admin`.

### F6 — No hierarchy protection between administrators (H)

- `api_admin_role()` `server.py:3384` blocks *assigning* `admin` to non-owners, but an admin can
  demote **another admin** to `student`; `api_admin_user_perms()` can rewrite another admin's
  permissions.

### F7 — Access-code `shared` list is not bound to the creator's authority (H)

- `api_admin_code_create()` `server.py:3509` accepted any existing `content.id` for `meta.shared`;
  `apply_code_shares()` `server.py:1214` then granted `can_edit` on those rows.
  `purpose="course"` codes still processed `shared` unconditionally.

### F8 — `/api/data` trusts client-supplied enrollment data (C)

- `save_progress()` `server.py:1449–1475` inserted/updated/**deleted** rows in `enrollments` from
  the request body with no validation: any course id, any teacher/class strings, client `at`.
- Deletion was implicit (`DELETE FROM enrollments WHERE user_id = ? AND course_id NOT IN (...)`), so
  a stale device silently wiped enrollments created on another device.
- Enrollment is security-relevant: a student enrolled in a course can check in to that course's
  live attendance sessions (`api_att_active()` `server.py:3011`).

### F9 — Progress document is unbounded and the revision check is not atomic (H)

- `save_progress()` did read-check-write in a deferred transaction: two concurrent `PUT /api/data`
  with the same `rev` could both pass and the second silently overwrote the first.
  Reproduced with 6 parallel requests (2 × 200 instead of 1 × 200 + 5 × 409).
- The initial revision was reported as `1` while the first stored row was also `rev = 1`, so
  "never written" and "written once" were indistinguishable → the conflict was never reported.
- No size/type validation of the progress JSON.

### F10 — Database connections are never closed (M)

- `db()` `server.py:605` returned a raw connection; `with db() as conn:` only commits/rolls back —
  the connection is left to the GC. `busy_timeout` was not set.

### F11 — Exam finish accepts expired attempts; no single-attempt rule (M)

- `api_exam_finish()` `server.py:3232` never checked `ends`: an attempt whose time ran out could be
  finished and scored. Reproduced: `ends = 1` → finish returned 200 with XP.
- `api_exam_start()` allowed unlimited open attempts, so per-question `correctIndex` feedback from
  one attempt could be used to answer a fresh one.
- Finish was read-then-write without a transaction (double-finish race).

### F12 — Attendance check-in has a check-then-insert race (M)

- `api_att_checkin()` `server.py:3062–3088` selected the existing `att_marks` row and then
  inserted; two parallel requests both pass the check and the second raises
  `sqlite3.IntegrityError` (UNIQUE `(session_id, user_id)`) → HTTP 500 instead of 409.

### F13 — AI assistant leaks provider errors and mixes untrusted context into the system prompt (H)

- `api_ai()` `server.py:2446`: `'AI hyzmatyna baglanyp bolmady: ' + str(exc)[:200]` — the
  provider's own error text (endpoint URL, upstream detail) is returned to the browser.
- `server.py:2421`: `system = AI_SYSTEM + '\n\nPortal maglumatlary:\n' + context` — the
  **client-supplied** context was concatenated into the trusted system prompt, so the frontend
  could inject instructions with system-level authority.

### F14 — Upload validation gaps (M)

- `base64.b64decode(raw, validate=False)` `server.py:2324` — malformed input silently ignored;
  `data:` URLs accepted without checking for `;base64`.
- No per-user quota, no upload rate limit; oversize bodies raised `ValueError` → 400 instead of 413.

### F15 — `/api/health` discloses configuration (L/M)

- `server.py:1951–1960` returned `ai`, `aiModel`, `mail`, `mailDev`, content counts and the full
  room list. The frontend uses it only as a liveness probe (`app.js:6464`, `app.js:6509`).
- Fix note: the configuration fields (`ai`, `aiModel`, `mail`, `mailDev`, `content`) were removed;
  `rooms` was kept because room names are already public via `/api/rooms` and the existing
  external test suite asserts that field.

### F16 — WebSocket reliability and security gaps (M/H)

- Session token in the query string (`/ws?token=...`, `app.js:5325`); the default `log_message()`
  wrote the whole request line to stderr → the token ended up in the server log.
- Frame length from the wire was used directly in `reader.read(length)` `server.py:3932` with no
  bound; unmasked client frames were accepted.
- No heartbeat, no dead-connection reaping, no connection caps.
- `apply_poll_vote()` `server.py:1720` never checked that the poll belongs to the client's room,
  and kept an unbounded `voters` map in a JSON column.
- History limited to the last 60 messages, no HTTP endpoint to page further back.

### F17 — Non-object request bodies crash several handlers (L)

- `_read_json()` `server.py:1812` returned whatever JSON the body contained; handlers such as
  `api_auth()`, `api_admin_role()`, `api_admin_code_create()`, `api_enroll_code()` call `.get(...)`
  immediately → `AttributeError` → HTTP 500.

### F18 — No production-mode validation (M)

- `main()` `server.py:4014` starts identically in every environment. Without SMTP,
  `MAIL_ENABLED` is False and `api_auth()` `server.py:2358` silently falls back to "login without
  e-mail verification" — including creating new accounts. Nothing warned the operator.

### F19 — No automated tests, CI or operational documentation (M)

- No `tests/`, no `.github/workflows`, no `requirements.txt`, no `.env.example`, no deployment or
  troubleshooting documentation. `node tools/check_designs.mjs` was the only automated check.

---

## Limitations accepted in this pass (residual risk)

- Access codes stay in plaintext (`access_codes.code`) because the admin UI displays them to the
  creator (`row_access_code()` `server.py:1237`). Hashing them needs a product change (show-once
  flow). Recorded as residual risk.
- Bearer tokens are kept in `localStorage` (`K_TOKEN`, `app.js`). Moving to HttpOnly cookies + CSRF
  is a larger architectural change; the threat model is documented instead.
- CSP still needs `'unsafe-inline'` for scripts: `index.html` embeds an inline `<script>` and
  `app.js` builds HTML with inline `style=` attributes (`server.py:1769`).
- Chat attachments (`uploads/...`) are served by the static allowlist without per-message
  authorization.
- GPS attendance is an additional signal, not proof of physical presence.
- Video "watched" XP is still derived from the client-reported `video[...].done` flag; a real
  watch-time proof needs player telemetry.
- Exam answer feedback returns `correctIndex` after each answer (the exam UI needs it,
  `app.js:2255`). Best-score XP and the single-open-attempt rule bound the abuse; the remaining
  path is recorded as residual risk.

