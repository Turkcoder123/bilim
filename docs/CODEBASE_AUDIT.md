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


---

# Second review — BILIM v1.1.0 → v1.2.0 (27 Dec 2026)

Baseline for this pass: commit `0efa82f` (v1.1.0). Every item below was verified against that
commit (code read + request reproduced) before it was changed. Line numbers are the
**post-fix** locations unless stated otherwise; symbol names are stable.

## Verified findings

| ID | Prio | Confirmed | Finding | Fix | Regression tests |
|---|---|---|---|---|---|
| **S1** | P0 | ✅ yes | XP was computed from client-controlled progress fields (`courses`, `video.done`, `collection`, `rooms`, `events`, `memory.best`, `math.best`) inside `save_progress()` → any client could mint XP by editing the progress document | `app/services/progress.py` + `/api/progress/start` + `/api/progress/complete`; `save_progress()` no longer awards XP | `tests/test_xp.py` (9) |
| **S2** | P0 | ✅ yes (nuance below) | geofence accepted out-of-range coordinates: `37.95 + 360` gives the same `sin/cos`, so the distance became ~0 m; session coordinates were never validated | `app/security/validation.py` + validation in `api_att_session_create/update`, `api_att_checkin`, `haversine_m` | `tests/test_geo.py` (6) |
| **S3** | P1 | ✅ yes | `script-src 'self' 'unsafe-inline'`; `index.html` and `index1..9.html` carried inline `<script>` | inline scripts moved to `boot.js` / `mobmenu.js`; `script-src 'self'` | `tests/test_security.py` (CSP ×3) |
| **S4** | P1 | ✅ yes | `access_codes.code` stored plaintext; listing showed every code; `email_codes.access_code` stored plaintext | HMAC-SHA256 digest (`code_hash`), plaintext shown once, migration #4 | `tests/test_access_codes.py` (9) |
| **S5** | P1 | ✅ yes | `RateLimiter.allow()` did `SELECT COUNT` then `INSERT` in separate statements → concurrent requests could all pass the limit | `allow()` is one `BEGIN IMMEDIATE` transaction (`_tx`), `rl_allow()` no longer commits the caller's tx | `tests/test_ratelimit.py` (5) |
| **S6** | P1 | ✅ yes | quota was read, then the file was written, then the row inserted → parallel uploads could exceed the quota; a write failure left the row | reservation row inside `BEGIN IMMEDIATE` before writing; temp file + `os.replace`; rollback + cleanup on failure | `tests/test_uploads.py` (2 new) |
| **S7** | P1 | ✅ yes | WS authenticated with the long-lived session token in the URL (`/ws?token=…`) | single-use short-lived ticket (`POST /api/ws/ticket`), `ws_tickets` table, revoke on logout; `BILIM_WS_ALLOW_TOKEN` keeps the old param for compatibility | `tests/test_chat.py` (5 new) |
| **S8** | P2 | ✅ yes | `api_exam_answer()` always returned `correctIndex`, so a formal exam leaked the answer bank through repeated attempts | server-side `exam_mode()`: `formal` hides feedback until `finish` (which returns `review`); `practice` keeps instant feedback; client cannot switch | `tests/test_exams.py` (2 new) |
| **S9** | P2 | ✅ partial | business logic concentrated in `server.py` | new `app/services/{xp,progress,access_codes,ws_tickets}.py`, `app/security/validation.py`; `server.py` delegates | covered by all of the above |
| **S10** | P2 | ✅ yes | no regression tests for the above | 87 → **128** tests; CI runs them | `python3 -m unittest discover` |

### S1 — XP integrity (root cause and fix)

- **Root cause:** `_award_progress_xp()` diffed the previous and the new progress document and
  wrote `xp_events` from that diff. The document is client-owned, so every XP kind that had a
  client-side counterpart became forgeable (`PUT /api/data {"courses": {"<kurs>": [0,1,2,3,4]}}`
  → 75 XP without any server-verifiable action).
- **Fix:** the progression document is UI state only. XP is written by `progress.complete()`
  after server-side checks: course exists + student enrolled + index in range + an open course
  session for modules; lesson exists + watch time ≤ elapsed time + minimum dwell for video;
  book/room/event exist; memory/math require an open session, a time gate and a bounded score
  (math 0–20, `elapsed ≥ max(min, score × 1.2)`). Every event keeps its historical `event_id`
  (`module:<key>:<idx>`, `video:<id>`, `collect:<title>`, …) so the unique index still
  guarantees “award once”.
- **Migration:** no data rewrite — existing `xp_events` are untouched, existing progress
  documents stay readable (they are now UI state), so no user loses XP or progress;
  `progress_sessions` is a new table (`CREATE TABLE IF NOT EXISTS`).
- **Frontend:** `app.js` opens a session (`xpStart`) when a course/lesson/game is opened and
  confirms the completion (`xpComplete`) instead of adding to `d.xp` locally (local/offline demo
  mode keeps the old arithmetic).
- **Remaining limitation:** the *decision* to call `complete` is still client-initiated (the
  server cannot observe that a lesson was really watched). The server now enforces everything it
  can verify: enrolment, existence, ordering, elapsed time versus claimed watch time, bounded
  scores, single award. A determined client can still wait out the timers; real anti-cheat would
  need player telemetry/heartbeats.

### S2 — GPS validation (nuance)

- `float('nan')` did **not** bypass the geofence before the fix (it produced `ValueError` inside
  `haversine_m`, which returned `-1` and the check-in was rejected), but: (a) latitude/longitude
  **ranges were never checked**, and a `+360°` shifted coordinate produced a *valid small*
  distance; (b) session coordinates were stored unvalidated; (c) the `-1` convention could be
  confused with “unknown”.
- **Fix:** `valid.coord_lat/coord_lng` (finite, −90..90 / −180..180), `coords_pair()`, applied to
  session create/update and to the student’s coordinates; `haversine_m()` refuses non-finite or
  out-of-range input and returns `-1` only for “cannot compute”. Valid coordinates keep the
  existing radius behaviour.

### S3 — CSP and session protection

- Reviewed: `Handler.CSP` (`server.py:2084`), `index.html` (one inline `<script>`), `index1..9.html`
  (identical inline menu script), `dizayn.html` (none). No inline `onclick=`/`javascript:` handlers
  exist anywhere (checked by a test).
- Fix: `boot.js` (viewport/theme bootstrap) and `mobmenu.js` (design-variant menu) are external
  files, referenced with `<script src=…>`; CSP is now `script-src 'self'` (no `unsafe-inline`, no
  `unsafe-eval`, no wildcards). `sw.js` precaches `boot.js` (cache version bumped `bilim-v14`).
- `style-src` still needs `'unsafe-inline'` because `app.js` renders `style="animation-delay:…"`
  attributes; that is a documented, scoped limitation (no script execution path).
- **Cookies vs Bearer:** evaluated and **not** changed in this pass. The token is a 256-bit
  random value kept in `localStorage`; there are no cookies, so there is no CSRF surface. Moving
  to HttpOnly cookies would add CSRF tokens, SameSite handling and a migration for every client
  (`app.js`, PWA service worker, tests, WebSocket handshake). The threat model (XSS is the
  relevant risk → CSP without `unsafe-inline` scripts, strict static allowlist, `nosniff`,
  `Referrer-Policy: same-origin`, session expiry + revocation) is documented in
  `docs/DEPLOYMENT.md` §10. Logout, session expiry and multi-device behaviour are unchanged.

### S4 — Access-code storage

- `app/services/access_codes.py`: canonical code → `HMAC-SHA256(pepper, code)`; lookups are by
  digest, usage decrement stays atomic (`UPDATE … WHERE code_hash = ? AND uses_left > 0`).
- `access_codes.code` (old column) keeps a non-reversible placeholder `h:<digest>` because the
  column is `UNIQUE NOT NULL`; migration #4 rewrites every legacy plaintext row to a hash and
  blanks the plaintext, so **active codes keep working**.
- `email_codes.access_code` now stores `id:<id>` (migration #4 converts pending rows too).
- Plaintext is returned **only** in the creation response (`row_access_code(row, plain=…)`); the
  admin listing returns `code: ''`, `masked: true` and never the digest. The admin UI shows
  `BILIM-••••-••••` and hides the QR button for masked rows; the QR is still generated at
  creation time from the plaintext.
- Pepper: `BILIM_CODE_PEPPER` env or `codes.local.json` (auto-created, mode 600, git-ignored,
  excluded from `deploy/push.sh` tarballs). **If the pepper is lost, existing codes stop
  matching** — back it up (documented in `docs/DEPLOYMENT.md`).
- Entropy: unchanged format `BILIM-XXXX-XXXX` (8 chars × 31-char alphabet ≈ 40 bit) — short-lived
  (≤ 60 min), rate-limited and now un-brute-forceable offline thanks to the pepper.

### S5/S6 — Atomicity of limiters and upload quota

- `RateLimiter` now owns its transaction: `_tx()` opens `BEGIN IMMEDIATE` only when the caller
  has no open transaction (otherwise the caller’s RESERVED lock already serialises the write and
  no nested-transaction error is possible). `allow()` = count + insert in one transaction;
  `release()` removes the newest hit so a successful login does not consume the budget.
- Upload: quota/file-count check **and** the `uploads` row are created in one `BEGIN IMMEDIATE`
  transaction before any byte is written; the payload goes to `.tmp-<name>` then `os.replace`;
  on any failure the temp file is removed and the reservation row is deleted (verified by making
  the upload directory read-only).

### S7 — WebSocket authentication

- `POST /api/ws/ticket` (Bearer auth required) issues a 24-byte random ticket bound to the user,
  valid `BILIM_WS_TICKET_TTL_SEC` (30 s) and usable exactly once (`UPDATE … SET used = 1 WHERE
  ticket = ? AND used = 0 AND expires >= ?`). Tickets are deleted on logout and purged by the
  maintenance job. `app.js` fetches a fresh ticket on every connect/reconnect; the session token
  never appears in the WS URL.
- `BILIM_WS_ALLOW_TOKEN=1` (default) keeps `?token=` working for older clients and the existing
  test suites; set it to `0` to enforce tickets only (covered by a test).
- **RFC 6455 library:** not replaced in this pass — the hand-written implementation now enforces
  the payload cap, mandates masked client frames, answers ping/pong, tracks pongs for dead-peer
  reaping and caps connections; the protocol tests in `tests/test_chat.py` cover the cases the
  review asked about (invalid/oversized/unauthorized/reconnect). A maintained library remains the
  recommended follow-up because `ThreadingHTTPServer` is not designed for many long-lived
  connections.

### S8 — Exam integrity

- Mode is derived server-side from the exam content (`exam_mode()`): explicit `mode` field, else
  `formal` when the exam has a security code. The client’s request body cannot change it.
- `formal`: `answer` returns `{saved: true, formal: true}` and stores the result internally;
  duplicates return 409 without the answer; `finish` returns `score` plus `review`
  (`[{i, answered, correct, correctIndex}]`) — the release point.
- `practice`: unchanged immediate feedback.
- Attempt ownership, server-clock timing, single-open-attempt and idempotent XP are unchanged.
- **Remaining limitation:** a client that deliberately opens a second attempt after finishing
  the first can still infer answers from the released `review` of attempt 1 (best-score XP is
  only awarded once, and both attempts are recorded in `exam_attempts`).

### S9/S10 — Architecture and regression

- New modules: `app/services/xp.py`, `app/services/progress.py`, `app/services/access_codes.py`,
  `app/services/ws_tickets.py`, `app/security/validation.py`. `server.py` handlers became thin
  wrappers (route → service → JSON). Remaining domains (courses, attendance, exams, chat, AI)
  still live in `server.py` — the next step is the same extraction pattern.
- Tests: 87 → **128** (`tests/test_xp.py`, `test_geo.py`, `test_access_codes.py`,
  `test_ratelimit.py`, plus new cases in `test_chat.py`, `test_uploads.py`, `test_security.py`,
  `test_exams.py`, `test_permissions.py`, `test_progress.py`).

