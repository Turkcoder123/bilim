"""Ösüş hadysalary (XP) — serwer taraply tassyklama.

`/api/data` (ösüş dokumany) **XP bermeýär** — ol diňe UI ýagdaýy. XP diňe şu
hyzmatdan, ýagny `POST /api/progress/complete` arkaly ýazylýar we her hadysa
serwer tarapyndan barlanýar:

| görnüş  | näme barlanýar | XP |
|---|---|---|
| `module` | kurs bar, ulanyjy ýazylan, indeks dogry, kurs sessiýasy açyk | 15 |
| `video`  | sapak bar, sessiýa açyk, görlen sekunt ≤ geçen wagt, iň az wagt | 25 |
| `collect`| kitap bar | 10 |
| `room`   | otag bar | 5 |
| `event`  | çäre bar | 10 |
| `memory` | sessiýa açyk, geçen wagt ≥ çäk, hereket sany dogry | 30 (bir gezek) |
| `math`   | serwer döreden 10 sorag, jogaplar we sessiýa wagty barlanýar | 5 / dereje |

Her hadysa `event_id` boýunça bir gezek ýazylýar (ýene ibermek XP goşmaýar).
"""
import datetime
import json
import secrets
import time

from app import config as cfg
from app.security import validation as valid
from app.services import xp as xp_svc

START_KINDS = ('course', 'lesson', 'memory', 'math')
COMPLETE_KINDS = ('module', 'video', 'collect', 'room', 'event', 'memory', 'math')
SESSION_TTL_MS = 4 * 3600 * 1000          # bir okuw sessiýasy iň köp 4 sagat
MATH_QUESTION_COUNT = 10                    # one server challenge contains ten questions
MEMORY_MAX_MOVES = 200


def now_ms():
    return int(time.time() * 1000)


def _content_row(conn, kind, needle):
    """Mazmun haty (key / id / title boýunça) ýa-da None."""
    needle = str(needle or '').strip()
    if not needle:
        return None
    return conn.execute(
        "SELECT * FROM content WHERE kind = ? AND (key = ? OR CAST(id AS TEXT) = ? OR title = ?)",
        (kind, needle, needle, needle)).fetchone()


def _content_data(row):
    try:
        data = json.loads(row['data'])
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _course_timestamp(value, end_of_day=False):
    """Parse an ISO course date/time into epoch milliseconds; naive times use server local time."""
    raw = str(value or '').strip()
    if not raw:
        return None
    try:
        parsed = datetime.datetime.fromisoformat(raw)
    except (TypeError, ValueError):
        return None
    if len(raw) == 10 and end_of_day:
        parsed = parsed.replace(hour=23, minute=59, second=59, microsecond=999999)
    return int(parsed.timestamp() * 1000)


def _course_info(conn, needle):
    row = _content_row(conn, 'course', needle)
    if not row:
        return None
    data = _content_data(row)
    try:
        modules = max(1, min(50, int(data.get('modules') or 0) or 1))
    except (TypeError, ValueError):
        modules = 1
    start_value = data.get('startAt') or data.get('startDate')
    end_value = data.get('endAt') or data.get('endDate')
    return {
        'key': str(data.get('id') or row['key'] or row['id']),
        'modules': modules,
        'start_ms': _course_timestamp(start_value),
        'end_ms': _course_timestamp(end_value, end_of_day=True),
    }


def _course_schedule_error(info, now=None):
    """Return a client-safe error when a course is not currently in its active window."""
    now = now_ms() if now is None else int(now)
    if info.get('start_ms') is not None and now < info['start_ms']:
        return 'Kurs entek başlamady'
    if info.get('end_ms') is not None and now > info['end_ms']:
        return 'Kursyň möhleti gutardy'
    return ''


def _create_session(conn, user_id, kind, ref, payload=None):
    now = now_ms()
    conn.execute('DELETE FROM progress_sessions WHERE expires < ?', (now,))
    sid = secrets.token_urlsafe(12)
    expires = now + SESSION_TTL_MS
    conn.execute('INSERT INTO progress_sessions(sid, user_id, kind, ref, started, expires, created, payload) '
                 'VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                 (sid, int(user_id), kind, str(ref), now, expires, now,
                  json.dumps(payload or {}, ensure_ascii=False)))
    return sid, expires


def _get_session(conn, user_id, kind, ref, sid):
    """Işjeň sessiýa (şol ulanyja we şol herekete degişli bolmaly)."""
    sid = str(sid or '').strip()
    if not sid:
        return None
    row = conn.execute('SELECT * FROM progress_sessions WHERE sid = ? AND user_id = ?',
                       (sid, int(user_id))).fetchone()
    if not row:
        return None
    if str(row['kind']) != kind or str(row['ref']) != str(ref):
        return None
    if int(row['expires']) < now_ms():
        return None
    return row


def _elapsed_sec(sess):
    return max(0.0, (now_ms() - int(sess['started'])) / 1000.0)


def content_rooms_of(conn):
    """Otag atlary (content kind=room; boş bolsa deslapky sanaw)."""
    out = set()
    for r in conn.execute("SELECT key, title, data FROM content WHERE kind = 'room'").fetchall():
        try:
            item = json.loads(r['data'])
        except Exception:
            item = {}
        item = item if isinstance(item, dict) else {}
        name = str(item.get('name') or item.get('title') or r['title'] or r['key'] or '').strip()
        if name:
            out.add(name)
    if not out:
        out = {'Elementary Group', 'English Lovers', 'Math Champions', 'General Chat'}
    return out


def _new_math_challenge():
    """Create a server-authoritative 10-question math challenge."""
    questions = []
    operations = ('+', '-', '×')
    deltas = (-3, -2, -1, 1, 2, 3, 5)
    for _ in range(MATH_QUESTION_COUNT):
        op = secrets.choice(operations)
        a = 2 + secrets.randbelow(18)
        b = 2 + secrets.randbelow(18)
        answer = a + b if op == '+' else a - b if op == '-' else a * b
        options = {answer}
        attempts = 0
        while len(options) < 4 and attempts < 100:
            delta = secrets.choice(deltas)
            options.add(answer + (delta * b if op == '×' else delta))
            attempts += 1
        while len(options) < 4:
            options.add(answer + len(options) + 7)
        option_list = list(options)
        secrets.SystemRandom().shuffle(option_list)
        questions.append({
            'a': a, 'b': b, 'op': op, 'answer': answer, 'options': option_list,
        })
    return questions


def start(conn, user_id, body):
    """Sessiýa başladýar → (status, payload)."""
    kind = str(body.get('kind') or '').strip()
    ref = str(body.get('id') or '').strip()[:80]
    if kind not in START_KINDS:
        return 400, {'error': 'nädogry hereket görnüşi'}
    if kind == 'course':
        info = _course_info(conn, ref)
        if not info:
            return 404, {'error': 'kurs tapylmady'}
        schedule_error = _course_schedule_error(info)
        if schedule_error:
            return 403, {'error': schedule_error}
        ref = info['key']
    elif kind == 'lesson':
        row = _content_row(conn, 'lesson', ref)
        if not row:
            return 404, {'error': 'sapak tapylmady'}
        ref = str(row['key'] or row['id'])
    else:
        ref = kind
    payload = {}
    challenge = None
    if kind == 'math':
        challenge = _new_math_challenge()
        payload = {'answers': [q['answer'] for q in challenge]}
        public_questions = [
            {key: value for key, value in question.items() if key != 'answer'}
            for question in challenge
        ]
    sid, expires = _create_session(conn, user_id, kind, ref, payload=payload)
    conn.commit()
    response = {'ok': True, 'sid': sid, 'expires': expires, 'kind': kind, 'ref': ref}
    if challenge is not None:
        response['challenge'] = public_questions
    return 200, response


def _award(conn, user_id, event_id, kind, entity):
    if xp_svc.xp_insert(conn, user_id, event_id, kind, xp_svc.XP_AMOUNTS[kind], entity):
        return xp_svc.XP_AMOUNTS[kind]
    return 0


def complete(conn, user, body):
    """Hadysany tassyklaýar we XP ýazýar → (status, payload)."""
    kind = str(body.get('kind') or '').strip()
    if kind not in COMPLETE_KINDS:
        return 400, {'error': 'nädogry hereket görnüşi'}
    user_id = int(user['id'])
    sid = body.get('sid')
    awarded = 0

    if kind == 'module':
        index = valid.score_int(body.get('index'), 0, 49)
        if index is None:
            return 400, {'error': 'modul indeksi nädogry'}
        info = _course_info(conn, body.get('id'))
        if not info:
            return 404, {'error': 'kurs tapylmady'}
        schedule_error = _course_schedule_error(info)
        if schedule_error:
            return 403, {'error': schedule_error}
        if index >= info['modules']:
            return 400, {'error': 'bu kursda beýle modul ýok'}
        enrolled = conn.execute(
            'SELECT 1 FROM enrollments WHERE user_id = ? AND course_id IN (?, ?)',
            (user_id, str(body.get('id') or ''), info['key'])).fetchone()
        if not enrolled:
            return 403, {'error': 'bu kursa ýazylmadyňyz'}
        sess = _get_session(conn, user_id, 'course', info['key'], sid)
        if sess is None:
            return 400, {'error': 'kurs sessiýasy tapylmady — sahypany täzeläň'}
        event_id = 'module:%s:%d' % (info['key'], index)
        already_awarded = conn.execute(
            'SELECT 1 FROM xp_events WHERE user_id = ? AND event_id = ?',
            (user_id, event_id),
        ).fetchone()
        if already_awarded:
            awarded = 0
        else:
            try:
                session_payload = json.loads(sess['payload'] or '{}')
                if not isinstance(session_payload, dict):
                    session_payload = {}
            except (TypeError, ValueError, json.JSONDecodeError):
                session_payload = {}
            last_module_at = valid.score_int(session_payload.get('last_module_at'), 0, 2**63 - 1) or 0
            reference_time = last_module_at or int(sess['started'])
            minimum_interval_ms = max(15, cfg.XP_MODULE_MIN_SEC) * 1000
            now = now_ms()
            if now - reference_time < minimum_interval_ms:
                return 429, {'error': 'moduly öwrenmek üçin azyndan 15 sekunt garaşyň'}
            awarded = _award(conn, user_id, event_id, 'module', info['key'])
            if awarded:
                session_payload['last_module_at'] = now
                conn.execute(
                    'UPDATE progress_sessions SET payload = ? WHERE sid = ? AND user_id = ?',
                    (json.dumps(session_payload, ensure_ascii=False), sid, user_id),
                )

    elif kind == 'video':
        row = _content_row(conn, 'lesson', body.get('id'))
        if not row:
            return 404, {'error': 'sapak tapylmady'}
        ref = str(row['key'] or row['id'])
        watched = valid.score_int(body.get('watched'), 0, 24 * 3600)
        if watched is None:
            return 400, {'error': 'görlen wagt nädogry'}
        sess = _get_session(conn, user_id, 'lesson', ref, sid)
        if sess is None:
            return 400, {'error': 'sapak sessiýasy tapylmady — sahypany täzeläň'}
        elapsed = _elapsed_sec(sess)
        if elapsed < cfg.XP_VIDEO_MIN_SEC:
            return 429, {'error': 'wideo entek gutarmady'}
        if watched < max(1, cfg.XP_VIDEO_MIN_SEC):
            return 400, {'error': 'wideo ýeterlik görülmedi'}
        if watched > elapsed + 2:
            return 400, {'error': 'görlen wagt hakyky wagt bilen gabat gelmeýär'}
        awarded = _award(conn, user_id, 'video:' + ref, 'video', ref)

    elif kind == 'collect':
        row = _content_row(conn, 'book', body.get('id'))
        if not row:
            return 404, {'error': 'kitap tapylmady'}
        awarded = _award(conn, user_id, 'collect:' + str(row['title'] or row['key'] or ''),
                         'collect', str(row['title'] or row['key'] or ''))

    elif kind == 'room':
        name = str(body.get('id') or '').strip()[:120]
        if name not in content_rooms_of(conn):
            return 404, {'error': 'otag tapylmady'}
        awarded = _award(conn, user_id, 'room:' + name, 'room', name)

    elif kind == 'event':
        row = _content_row(conn, 'event', body.get('id'))
        if not row:
            return 404, {'error': 'çäre tapylmady'}
        title = str(row['title'] or row['key'] or '')
        awarded = _award(conn, user_id, 'event:' + title, 'event', title)

    elif kind == 'memory':
        sess = _get_session(conn, user_id, 'memory', 'memory', sid)
        if sess is None:
            return 400, {'error': 'oýun sessiýasy tapylmady — oýny täzeden açyň'}
        if _elapsed_sec(sess) < cfg.XP_GAME_MIN_SEC:
            return 429, {'error': 'oýun entek gutarmady'}
        moves = valid.score_int(body.get('moves'), 4, MEMORY_MAX_MOVES)
        if moves is None:
            return 400, {'error': 'hereket sany nädogry'}
        awarded = _award(conn, user_id, 'memory:first', 'memory', 'memory')

    elif kind == 'math':
        sess = _get_session(conn, user_id, 'math', 'math', sid)
        if sess is None:
            return 400, {'error': 'oýun sessiýasy tapylmady — oýny täzeden açyň'}
        try:
            challenge = json.loads(sess['payload'] or '{}')
            expected = challenge.get('answers') if isinstance(challenge, dict) else None
        except (TypeError, ValueError, json.JSONDecodeError):
            expected = None
        submitted = body.get('answers')
        if not isinstance(expected, list) or len(expected) != MATH_QUESTION_COUNT:
            return 400, {'error': 'matematika synagy nädogry'}
        if not isinstance(submitted, list) or len(submitted) != len(expected):
            return 400, {'error': 'ähli soraglara jogap iberiň'}
        answers = [valid.score_int(value, -10000, 10000) for value in submitted]
        if any(value is None for value in answers):
            return 400, {'error': 'jogaplaryň görnüşi nädogry'}
        score = sum(1 for answer, correct in zip(answers, expected) if answer == correct)
        if _elapsed_sec(sess) < max(cfg.XP_GAME_MIN_SEC, len(expected) * 1.2):
            return 429, {'error': 'netije hakykata gabat gelmeýär'}
        awarded = xp_svc.math_award(conn, user_id, score)

    # Ýeke ulanylýan sessiýalar (wideo, oýunlar) tassyklandan soň pozulýar.
    # Kurs sessiýasy bolsa birnäçe modul üçin açyk galýar.
    if kind in ('video', 'memory', 'math') and sid:
        conn.execute('DELETE FROM progress_sessions WHERE sid = ? AND user_id = ?',
                     (str(sid), user_id))
    conn.commit()
    return 200, {'ok': True, 'awarded': int(awarded), 'xp': xp_svc.xp_total(conn, user_id),
                 'kind': kind}

