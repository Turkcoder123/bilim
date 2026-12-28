#!/usr/bin/env python3
"""BILIM Education Center — merkezi sunucu (tek dosya, sıfır bağımlılık).

- Statik dosyalar + HTTP Range (video sarma)
- REST API: /api/... (hesap, oturum, ilerleme, kurslar, çareler, odalar)
- WebSocket /ws: oda bazlı canlı sohbet (RFC 6455, elle yazıldı)
- SQLite veritabanı: bilim.db

    python3 server.py [port]
"""
import base64
import calendar
import datetime
import hashlib
import hmac
import json
import math
import os
import re
import secrets
import smtplib
import socket
import sqlite3
import ssl
import struct
import sys
import threading
import time
from email.message import EmailMessage
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
import urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

# Modulýar bölekler (app/): sazlamalar, parol, sessiýa, rate limit, log, hyzmatlar
from app import config as cfg                                    # noqa: E402
from app import logs as applog                                   # noqa: E402
from app.auth import sessions as session_store                   # noqa: E402
from app.security import passwords as pwhash                     # noqa: E402
from app.security import validation as valid                     # noqa: E402
from app.security.rate_limit import RateLimiter                  # noqa: E402
from app.services import access_codes as code_svc                # noqa: E402
from app.services import progress as progress_svc              # noqa: E402
from app.services import ws_tickets as ws_tickets                # noqa: E402
from app.services import xp as xp_svc                            # noqa: E402
from app.services.mail import (                                   # noqa: E402
    MAIL_CFG, MAIL_ENABLED, CODE_TTL_MS, CODE_RESEND_MS, CODE_MAX_ATTEMPTS,
    CODE_LOCK, mail_text, send_mail_code, _mail_config,
)
from app.services.ai import (                                     # noqa: E402
    AI_CFG, AI_URL, AI_MODEL, AI_KEY, AI_TIMEOUT, AI_RATE,
    AI_SYSTEM, AI_DRAFT_SYSTEM, _ai_config,
)
from app.database_schema import SCHEMA                            # noqa: E402
from app.database import Database                            # noqa: E402
from app.database_migrations import run_migrations             # noqa: E402
from app.database_bootstrap import ensure_compatibility_columns  # noqa: E402
from app.content_seed import CONTENT_KINDS, seed_content          # noqa: E402
from app.services.content import (                                  # noqa: E402
    row_content, content_list, save_content, cleanup_content_refs,
    content_shared_with, content_can_edit, content_item_for_user,
)
from app.security.permissions import (                            # noqa: E402
    PERM_CATALOG, PERM_IDS, ROLE_PERMS, _perm_lists, effective_perms,
    user_perms, has_perm, perm_payload, clean_perm_input,
)
from app.services import websocket as websocket_svc

WS_LOCK = websocket_svc.WS_LOCK
ROOM_CLIENTS = websocket_svc.ROOM_CLIENTS
Client = websocket_svc.Client
ws_frame = websocket_svc.ws_frame
ws_broadcast = websocket_svc.ws_broadcast
ws_presence = websocket_svc.ws_presence
ws_total_clients = websocket_svc.ws_total_clients
ws_room_full = websocket_svc.ws_room_full
ws_join = websocket_svc.ws_join
ws_leave = websocket_svc.ws_leave
ws_reap_dead = websocket_svc.ws_reap_dead
ws_heartbeat_loop = websocket_svc.ws_heartbeat_loop
_clean_meta = websocket_svc._clean_meta
save_message = websocket_svc.save_message
_row_message = websocket_svc._row_message
load_messages = websocket_svc.load_messages
apply_poll_vote = websocket_svc.apply_poll_vote
from app.api import auth as auth_api, uploads as uploads_api
from app.api import courses as courses_api, attendance as attendance_api
from app.api import exams as exams_api, admin as admin_api, chat as chat_api
from app.api._runtime import bind_api_globals


APP_VERSION = '1.2.0'
DB_PATH = cfg.DB_PATH
# Dağıtım için: BILIM_HOST (örn. '::' = IPv4 + IPv6) ve BILIM_PORT ortam değişkenleri.
# Yerel kullanım aynen kalır:  python3 server.py [port]  → 0.0.0.0:1234
HOST = cfg.HOST
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else cfg.PORT
WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
RANGE_RE = re.compile(r'^bytes=(\d*)-(\d*)$')


class PayloadTooLarge(Exception):
    """Göwde çäkden uly (HTTP 413)."""


BUILTIN_ROOMS = {
    'Elementary Group': 134,
    'English Lovers': 98,
    'Math Champions': 67,
    'General Chat': 203,
}

# ----------------------------------------------------------------------
# Veritabanı
# ----------------------------------------------------------------------
# Database schema lives in app/database_schema.py.


UPLOAD_DIR = cfg.UPLOAD_DIR
UPLOAD_MAX = 3 * 1024 * 1024          # 3 MB (decoded)
UPLOAD_EXT = {
    'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif',
    'video/mp4': 'mp4', 'video/webm': 'webm',
    'audio/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/mp4': 'm4a',
    'application/pdf': 'pdf', 'text/plain': 'txt', 'text/csv': 'csv',
    'application/zip': 'zip',
}
MESSAGE_KINDS = ('text', 'image', 'video', 'file', 'audio', 'location', 'poll')

# Ýoklama (gatnaşyk): ýagdaýlar we demo sapak sanawy
ATT_STATUSES = ('present', 'late', 'absent', 'excused')
ATT_COURSES = (
    'English — Headway (Beginner)',
    'English — English File (Elementary)',
    'Matematika — Mental arifmetik',
    'Rus dili — Русский сувенир 1',
    'Web design — HTML/CSS esaslary',
)
STAFF_ROLES = ('teacher', 'admin', 'owner')
ROLES = ('student', 'teacher', 'admin', 'owner')
ROLE_NAMES = {'student': 'Okuwçy', 'teacher': 'Mugallym', 'admin': 'Ýönetim', 'owner': 'Baş ýönetim'}


# Permission policy lives in app/security/permissions.py.

# ----------------------------------------------------------------------
# Hereket (aktivite) logy — ulanyjylaryň ähli işleri (owner/admin hem)
# ----------------------------------------------------------------------
def log_activity(user, action, entity='', entity_id='', detail=None, ip=''):
    """activity_log tablisasyna ýazýar (ýalňyşlyk işiň özüni bozmaz)."""
    try:
        u = user or {}
        with db() as conn:
            conn.execute(
                'INSERT INTO activity_log(ts, user_id, email, name, role, action, entity, entity_id, detail, ip) '
                'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (now_ms(), u.get('id'), str(u.get('email') or ''), str(u.get('name') or ''),
                 str(u.get('role') or ''), str(action)[:60], str(entity or '')[:40],
                 str(entity_id or '')[:60],
                 json.dumps(detail or {}, ensure_ascii=False)[:1000], str(ip or '')[:60]))
            conn.commit()
    except Exception:
        pass


def log_rows(conn, user, action_prefix='', who='', entity='', ts_from=0, ts_to=0, limit=100, offset=0):
    """Log ýazgylaryny süzgüden geçirip gaýtarýar (jemi san bilen)."""
    where, args = [], []
    if not has_perm(user, 'logs.all'):
        where.append('(user_id = ? OR email = ?)')
        args += [user.get('id'), str(user.get('email') or '').lower()]
    if action_prefix:
        where.append('action LIKE ?')
        args.append(str(action_prefix).replace('%', '') + '%')
    if who:
        like = '%' + str(who).lower() + '%'
        where.append('(lower(email) LIKE ? OR lower(name) LIKE ? '
                     'OR user_id IN (SELECT id FROM users WHERE code LIKE ?))')
        args += [like, like, like]
    if entity:
        where.append('entity = ?')
        args.append(entity)
    if ts_from:
        where.append('ts >= ?')
        args.append(int(ts_from))
    if ts_to:
        where.append('ts <= ?')
        args.append(int(ts_to))
    sql = 'SELECT * FROM activity_log'
    if where:
        sql += ' WHERE ' + ' AND '.join(where)
    total = conn.execute('SELECT COUNT(*) AS n FROM (' + sql + ')', args).fetchone()['n']
    rows = conn.execute(sql + ' ORDER BY id DESC LIMIT ? OFFSET ?', args + [limit, offset]).fetchall()
    out = []
    for r in rows:
        try:
            detail = json.loads(r['detail'] or '{}')
        except Exception:
            detail = {}
        out.append({'id': r['id'], 'ts': r['ts'], 'userId': r['user_id'], 'email': r['email'],
                    'name': r['name'], 'role': r['role'], 'action': r['action'],
                    'entity': r['entity'], 'entityId': r['entity_id'], 'detail': detail, 'ip': r['ip']})
    return out, int(total)


def _owner_emails():
    """Baş ýönetim (owner) e-poçtalary: BILIM_OWNER_EMAIL ýa-da owner.local.json.

    Diňe serwerde kesgitlenýär — UI-dan owner atanyp bilinmez.
    """
    raw = os.environ.get('BILIM_OWNER_EMAIL', '')
    try:
        with open(os.path.join(ROOT, 'owner.local.json'), 'r', encoding='utf-8') as fh:
            local = json.load(fh)
        if isinstance(local, dict):
            val = local.get('owner') or local.get('emails') or ''
            if isinstance(val, list):
                raw += ',' + ','.join(str(x) for x in val)
            elif isinstance(val, str):
                raw += ',' + val
    except Exception:
        pass
    return {e.strip().lower() for e in raw.split(',') if e.strip()}


OWNER_EMAILS = _owner_emails()

# Access code: BILIM-XXXX-XXXX (app/services/access_codes.py — plaintext saklanmaýar)
ACCESS_ALPHABET = code_svc.ACCESS_ALPHABET
ACCESS_TTL_MAX_MIN = code_svc.ACCESS_TTL_MAX_MIN
ACCESS_USES_MAX = code_svc.ACCESS_USES_MAX
normalize_access_code = code_svc.normalize_access_code
find_access_code = code_svc.find_access_code
consume_access_code = code_svc.consume_access_code
new_access_code = code_svc.new_access_code


db = Database(DB_PATH).connect

def init_db():
    with db() as conn:
        conn.executescript(SCHEMA)
        ensure_compatibility_columns(conn)
        conn.commit()
        run_migrations(conn, code_svc, cfg.SESSION_TTL_MS)
        seed_content(conn, ROOT, now_ms)
    os.makedirs(UPLOAD_DIR, exist_ok=True)


def now_ms():
    return int(time.time() * 1000)


# ----------------------------------------------------------------------
# XP ulgamy — XP diňe serwerde, hadysalar (xp_events) esasynda hasaplanýar
# ----------------------------------------------------------------------
XP_AMOUNTS = xp_svc.XP_AMOUNTS
xp_total = xp_svc.xp_total
xp_insert = xp_svc.xp_insert


def _content_has(conn, kind, needle):
    """Mazmunyň bardygyny barlaýar (key, id ýa-da ady boýunça)."""
    needle = str(needle or '').strip()
    if not needle:
        return None
    return conn.execute(
        "SELECT * FROM content WHERE kind = ? AND (key = ? OR CAST(id AS TEXT) = ? OR title = ?)",
        (kind, needle, needle, needle)).fetchone()


def _course_modules(conn, candle):
    try:
        item = json.loads(candle['data'])
        return max(0, min(50, int(item.get('modules') or 0))), str(item.get('id') or candle['key'] or '')
    except Exception:
        return 0, ''


# ----------------------------------------------------------------------
# Sınav (synag) — soraglar we dogry jogap serwerde; synag sessiýasy (attempt)
# ----------------------------------------------------------------------
EXAM_GRACE_MS = 15000       # synag jogabyny/tamamlamasyny ibermek üçin tor gijigine çydamly arakesme


def exam_mode(item):
    """Synag tertibi: `formal` (dogry jogaplar gutarýança gizlin) ýa-da `practice`.

    Tertip diňe mazmundan (serwer tarapyndan) kesgitlenýär — müşderi üýtgedip
    bilmez. `mode` görkezilmese: güvenlik kody bar bolsa `formal`.
    """
    item = item if isinstance(item, dict) else {}
    mode = str(item.get('mode') or '').strip().lower()
    if mode in ('formal', 'practice'):
        return mode
    return 'formal' if str(item.get('code') or '').strip() else 'practice'


def exam_bank(item):
    """content `exam` hatynyň soraglary: [{q, options[], correct}] (dogry jogap indeksi)."""
    out = []
    qs = item.get('questions') if isinstance(item, dict) else None
    for q in (qs or []):
        if not isinstance(q, dict):
            continue
        opts = [str(o) for o in (q.get('options') or []) if str(o).strip()]
        if len(opts) < 2:
            continue
        try:
            correct = int(q.get('correct') or 0)
        except (TypeError, ValueError):
            correct = 0
        if correct < 0 or correct >= len(opts):
            correct = 0
        out.append({'q': str(q.get('q') or ''), 'options': opts, 'correct': correct})
    return out


def exam_attempts_summary(conn, user_id):
    """Ulanyjynyň synag netijeleri: {exam_key: {best,last,plays,at}} (diňe serwerden)."""
    rows = conn.execute(
        "SELECT exam_key, MAX(score) AS best, COUNT(*) AS plays, MAX(finished) AS at FROM exam_attempts "
        "WHERE user_id = ? AND status = 'done' GROUP BY exam_key", (user_id,)).fetchall()
    out = {}
    for r in rows:
        last = conn.execute(
            "SELECT score FROM exam_attempts WHERE user_id = ? AND exam_key = ? AND status = 'done' "
            "ORDER BY id DESC LIMIT 1", (user_id, r['exam_key'])).fetchone()
        out[r['exam_key']] = {'best': int(r['best'] or 0), 'last': int(last['score'] if last else 0),
                              'plays': int(r['plays'] or 0), 'at': int(r['at'] or 0)}
    return out


def _strip_exam(item, full=False):
    """Synag mazmunyndan dogry jogaplary (we güvenlik kodyny) aýyrýar (diňe redaktorlara doly)."""
    if item.get('_kind') != 'exam' or full:
        return item
    qs = item.get('questions')
    item['questionCount'] = len(qs) if isinstance(qs, list) else 0
    item.pop('questions', None)
    item.pop('code', None)
    return item


# ----------------------------------------------------------------------
# Brute-force we umumy çäklendirme (rate limit) — SQLite esasyly
# ----------------------------------------------------------------------
AUTH_RL_MAX = cfg.RL_PASSWORD_MAX       # 10 minutda iň köp nädogry synanyşyk (hesap üçin)
AUTH_RL_IP_MAX = cfg.RL_IP_MAX          # şol IP üçin iň köp
AUTH_RL_WINDOW = cfg.RL_WINDOW_MS       # penjire (ms)

# Hereket boýunça çäkler: iň köp san / penjire (ms)
RL_LIMITS = {
    'login_pw': (AUTH_RL_MAX, AUTH_RL_WINDOW),
    'login_ip': (AUTH_RL_IP_MAX, AUTH_RL_WINDOW),
    'verify_ip': (cfg.RL_IP_MAX, AUTH_RL_WINDOW),
    'verify_mail': (10, AUTH_RL_WINDOW),
    'code_ip': (30, AUTH_RL_WINDOW),
    'access_ip': (cfg.RL_ACCESS_MAX, AUTH_RL_WINDOW),
    'enroll_u': (20, AUTH_RL_WINDOW),
    'checkin_u': (30, AUTH_RL_WINDOW),
    'upload_u': (40, AUTH_RL_WINDOW),
    'ai_u': (15, 60 * 1000),
    'exam_u': (20, AUTH_RL_WINDOW),
    'chat_u': (30, 10 * 1000),
    'diag_ip': (30, 60 * 1000),
    'ws_ticket': (60, 60 * 1000),
}


def rl_blocked(conn, key, limit=AUTH_RL_MAX, window=None):
    """Açar boýunça nädogry synanyşyk çägi doldumy?"""
    return RateLimiter(conn).blocked(key, limit, window or AUTH_RL_WINDOW)


def rl_hit(conn, key, window=None):
    """Nädogry synanyşygy ýazýar."""
    RateLimiter(conn).hit(key, window or AUTH_RL_WINDOW)
    conn.commit()
    return True


def rl_allow(conn, kind, ident):
    """(hereket, açar) üçin ATOMIK sanap-goý: çäk ýetmedik bolsa bellik goýýar we True.

    `RateLimiter.allow()` öz tranzaksiýasyny (`BEGIN IMMEDIATE`) açýar ýa-da
    çagyryjynyň eýýäm açyk tranzaksiýasynyň içinde işleýär — şonuň üçin bu ýerde
    `commit()` çagyrylmaýar.
    """
    limit, window = RL_LIMITS.get(kind, (AUTH_RL_MAX, AUTH_RL_WINDOW))
    return RateLimiter(conn).allow('%s:%s' % (kind, ident), limit, window)


def rl_release(conn, kind, ident):
    """Üstünlikli bolan hereketiň soňky belligini yzyna alýar (hasaba alynmaz)."""
    return RateLimiter(conn).release('%s:%s' % (kind, ident))


# ----------------------------------------------------------------------
# Ýükleme: faýl görnüşi we hakyky mazmun (magic bytes) barlagy
# ----------------------------------------------------------------------
UPLOAD_SIGS = {
    'image/png': (b'\x89PNG\r\n\x1a\n',),
    'image/jpeg': (b'\xff\xd8\xff',),
    'image/gif': (b'GIF87a', b'GIF89a'),
    'application/pdf': (b'%PDF',),
    'video/webm': (b'\x1a\x45\xdf\xa3',),
    'audio/webm': (b'\x1a\x45\xdf\xa3',),
    'audio/ogg': (b'OggS',),
    'audio/wav': (b'RIFF',),
    'audio/mpeg': (b'ID3', b'\xff\xfb', b'\xff\xf3', b'\xff\xf2'),
    'application/zip': (b'PK\x03\x04',),
    'text/plain': (),
    'text/csv': (),
}


def upload_content_ok(mime, blob):
    """MIME boýunça faýlyň hakyky mazmunyny barlaýar (magic bytes)."""
    if mime == 'image/webp':
        return len(blob) > 12 and blob[:4] == b'RIFF' and blob[8:12] == b'WEBP'
    if mime in ('video/mp4', 'audio/mp4'):
        return len(blob) > 12 and blob[4:8] == b'ftyp'
    sigs = UPLOAD_SIGS.get(mime)
    if sigs is None:
        return False
    if sigs == ():
        return True
    return any(blob.startswith(s) for s in sigs)


B64_RE = re.compile(r'^[A-Za-z0-9+/]+={0,2}$')


def b64_strict(raw):
    """Base64-i doly barlaýar: boşluklar aýrylýar, nädogry nyşan → ValueError."""
    text = re.sub(r'\s+', '', str(raw or ''))
    if not text or len(text) % 4 != 0 or len(text) > 6_000_000 or not B64_RE.match(text):
        raise ValueError('nädogry base64')
    return base64.b64decode(text, validate=True)


# ----------------------------------------------------------------------
# Hesap yardımcıları
# ----------------------------------------------------------------------
def hash_password(password, salt=None):
    """Täze hash: `pbkdf2_sha256$<iterasiýa>$<hex>` (algoritm + parametr hash bilen)."""
    return pwhash.hash_password(password, salt=salt, iterations=cfg.PBKDF2_ITERATIONS)


def verify_password(password, salt, expected):
    """Köne (prefixsiz) we täze (wersiýaly) hash-laryň ikisini hem barlaýar."""
    return pwhash.verify_password(password, salt, expected)


def password_needs_rehash(stored):
    return pwhash.needs_rehash(stored, iterations=cfg.PBKDF2_ITERATIONS)


def upgrade_password_hash(user_id, password):
    """Şowly girişden soň hash-y täze parametrler bilen täzelär (açarsyz migrasiýa)."""
    salt, digest = hash_password(password)
    with db() as conn:
        conn.execute('UPDATE users SET salt = ?, hash = ? WHERE id = ?', (salt, digest, int(user_id)))
        conn.commit()
    return True


# ----------------------------------------------------------------------
# Giriş tassyklaýyş kody (e-poçta bilen)
# ----------------------------------------------------------------------
def _code_digest(code, salt):
    return hashlib.sha256((str(code) + salt).encode('utf-8')).hexdigest()


def issue_login_code(email, role=None, pw_salt=None, pw_hash=None, access_code=None, resend=False):
    """6 sanly kod döredip DB-de saklaýar. (code, error) gaýtarýar."""
    now = now_ms()
    with CODE_LOCK:
        with db() as conn:
            row = conn.execute('SELECT * FROM email_codes WHERE email = ?', (email,)).fetchone()
            if resend and row and now - int(row['created']) < CODE_RESEND_MS:
                wait = int((CODE_RESEND_MS - (now - int(row['created']))) / 1000) + 1
                return None, 'Kod ýakynda iberildi. %d sekuntdan soň täzeden iberip bilersiňiz.' % wait
            code = '%06d' % secrets.randbelow(1000000)
            salt = secrets.token_hex(8)
            conn.execute(
                'INSERT INTO email_codes(email, code_hash, salt, expires, attempts, created, role, pw_salt, pw_hash, access_code) '
                'VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?) '
                'ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, salt = excluded.salt, '
                'expires = excluded.expires, attempts = 0, created = excluded.created, '
                'role = COALESCE(excluded.role, email_codes.role), '
                'pw_salt = COALESCE(excluded.pw_salt, email_codes.pw_salt), '
                'pw_hash = COALESCE(excluded.pw_hash, email_codes.pw_hash), '
                'access_code = COALESCE(excluded.access_code, email_codes.access_code)',
                (email, _code_digest(code, salt), salt, now + CODE_TTL_MS, now, role, pw_salt, pw_hash, access_code))
            conn.commit()
    return code, None


def drop_login_code(email):
    with db() as conn:
        conn.execute('DELETE FROM email_codes WHERE email = ?', (email,))
        conn.commit()


def row_user(row):
    keys = row.keys()
    role = row['role']
    raw = (row['perms'] if 'perms' in keys else '') or '{}'
    grant, deny = _perm_lists(raw)
    return {
        'id': row['id'], 'email': row['email'], 'name': row['name'],
        'role': role, 'code': (row['code'] if 'code' in keys else '') or '',
        'created': row['created'] if 'created' in keys else 0,
        'perms': sorted(effective_perms(role, raw)),
        'permGrant': sorted(grant), 'permDeny': sorted(deny),
    }


# ----------------------------------------------------------------------
# Ulanyjy ID-si we access code-lar
# ----------------------------------------------------------------------
def gen_user_code(conn, role):
    """Ulanyjy ID-si: okuwçy 2026xxxxxx (10 hane), personel xxxxxx (6 hane)."""
    for _ in range(300):
        n = secrets.randbelow(1000000)
        code = ('2026%06d' % n) if role == 'student' else ('%06d' % n)
        if not conn.execute('SELECT 1 FROM users WHERE code = ?', (code,)).fetchone():
            return code
    raise ValueError('ID generasiýasy başartmady')


def ensure_user_code(conn, row):
    """ID-si ýok bolsa döredip, täzelenen haty gaýtarýar."""
    if row is None:
        return None
    if (row['code'] if 'code' in row.keys() else '') or '':
        return row
    conn.execute('UPDATE users SET code = ? WHERE id = ?', (gen_user_code(conn, row['role']), row['id']))
    conn.commit()
    return conn.execute('SELECT * FROM users WHERE id = ?', (row['id'],)).fetchone()


# ----------------------------------------------------------------------
# Mazmun (content): kurslar, sapaklar, synaglar, çäreler, kitaplar, oýunlar, otaglar
# ----------------------------------------------------------------------
def content_rooms():
    """{oda ady: esasy agza sany} — `content` (kind=room); boş bolsa BUILTIN_ROOMS."""
    with db() as conn:
        rows = conn.execute("SELECT * FROM content WHERE kind = 'room' ORDER BY sort, id").fetchall()
    out = {}
    for r in rows:
        item = row_content(r)
        name = str(item.get('name') or item.get('title') or '').strip()
        if not name:
            continue
        try:
            out[name] = int(item.get('members') or 0)
        except (TypeError, ValueError):
            out[name] = 0
    return out or dict(BUILTIN_ROOMS)


def _json_or_empty(raw):
    try:
        val = json.loads(raw or '{}')
        return val if isinstance(val, dict) else {}
    except Exception:
        return {}


def apply_course_code(conn, user, code_row):
    """Kurs kody: okuwçyny kursa ýazýar (mugallym + synp meta-dan). Täze ýazylma → XP."""
    if not code_row or (code_row['purpose'] or '') != 'course':
        return False
    cid = str(code_row['course_id'] or '').strip()
    if not cid:
        return False
    meta = _json_or_empty(code_row['meta'] if 'meta' in code_row.keys() else '{}')
    now = now_ms()
    existed = conn.execute('SELECT 1 FROM enrollments WHERE user_id = ? AND course_id = ?',
                           (user['id'], cid)).fetchone()
    conn.execute(
        'INSERT INTO enrollments(user_id, course_id, teacher, cls, cls_id, time, room, created) '
        'VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(user_id, course_id) DO UPDATE SET '
        'teacher = excluded.teacher, cls = excluded.cls, cls_id = excluded.cls_id, '
        'time = excluded.time, room = excluded.room',
        (user['id'], cid, str(meta.get('teacher') or ''), str(meta.get('cls') or ''),
         str(meta.get('clsId') or ''), str(meta.get('time') or ''), str(meta.get('room') or ''), now))
    if not existed:
        info = _course_info(conn, cid)
        if info:
            xp_insert(conn, user['id'], 'enroll:' + info['key'], 'enroll', XP_AMOUNTS['enroll'], info['key'])
    conn.commit()
    return True


def apply_code_perms(conn, user, code_row):
    """Access code-yň meta-syndaky izinleri ulanyja geçirýär (kod döredilende saýlanan izinler)."""
    if not code_row or user is None:
        return user
    meta = _json_or_empty(code_row['meta'] if 'meta' in code_row.keys() else '{}')
    if 'perms' not in meta and 'deny' not in meta:
        return user
    grant, deny = _perm_lists({'grant': meta.get('perms') or [], 'deny': meta.get('deny') or []})
    conn.execute('UPDATE users SET perms = ? WHERE id = ?',
                 (json.dumps({'grant': sorted(grant), 'deny': sorted(deny)}, ensure_ascii=False), user['id']))
    conn.commit()
    return conn.execute('SELECT * FROM users WHERE id = ?', (user['id'],)).fetchone()


def apply_code_shares(conn, user, code_row):
    """Kodyň `meta.shared` sanawyndaky mazmunlara ortake erişim berýär (diňe personel üçin)."""
    if not code_row or user is None or user['role'] not in STAFF_ROLES:
        return
    meta = _json_or_empty(code_row['meta'] if 'meta' in code_row.keys() else '{}')
    ids = meta.get('shared') if isinstance(meta.get('shared'), list) else []
    now = now_ms()
    for cid in ids[:50]:
        try:
            crow = conn.execute('SELECT id, owner_id FROM content WHERE id = ?', (int(cid),)).fetchone()
        except (TypeError, ValueError):
            crow = None
        if not crow:
            continue
        if crow['owner_id'] and int(crow['owner_id']) == int(user['id']):
            continue
        conn.execute(
            'INSERT INTO content_shares(content_id, user_id, can_edit, created_by, created) '
            'VALUES (?, ?, 1, ?, ?) ON CONFLICT(content_id, user_id) DO UPDATE SET can_edit = 1',
            (crow['id'], user['id'], code_row['created_by'], now))
    conn.commit()


def _access_code_by_ref(conn, ref):
    """`email_codes.access_code` salgysy → `access_codes` haty.

    Täze görnüş: `id:<id>`. Köne görnüş (gabatlyk üçin): plaintext kod — hash
    arkaly tapylýar.
    """
    ref = str(ref or '').strip()
    if not ref:
        return None
    if ref.startswith('id:'):
        try:
            return conn.execute('SELECT * FROM access_codes WHERE id = ?', (int(ref[3:]),)).fetchone()
        except ValueError:
            return None
    digest = code_svc.code_digest(code_svc.normalize_access_code(ref) or ref)
    return conn.execute('SELECT * FROM access_codes WHERE code_hash = ? ORDER BY id DESC LIMIT 1',
                        (digest,)).fetchone()


def row_access_code(row, plain=None):
    """Kodyň UI görnüşi (plaintext diňe döredilen pursatda berilýär)."""
    meta = _json_or_empty(row['meta'] if 'meta' in row.keys() else '{}')
    perms = sorted(effective_perms(row['role'], {'grant': meta.get('perms') or [],
                                                'deny': meta.get('deny') or []}))
    return code_svc.row_access_code(row, plain=plain, perms=perms)


def user_for_token(token):
    """Işjeň sessiýanyň ulanyjysy. Möhleti geçen token kabul edilmeýär we pozulýar."""
    if not token:
        return None
    with db() as conn:
        return session_store.user_for_token(conn, token)


def new_session(user_id):
    """Täze sessiýa döredýär (möhletli, möhleti geçenler arassalanýar)."""
    with db() as conn:
        session_store.purge_expired(conn)
        return session_store.new_session(conn, user_id, cfg.SESSION_TTL_MS)


def revoke_sessions_for_user(user_id, keep=None):
    """Rol/parol üýtgände ulanyjynyň sessiýalaryny ýatyrmak."""
    with db() as conn:
        return session_store.revoke_all_for_user(conn, user_id, keep=keep)


def default_progress():
    return {
        'xp': 0, 'courses': {}, 'enroll': {}, 'collection': [],
        'quiz': {'best': 0, 'last': 0, 'plays': 0}, 'exams': {},
        'video': {}, 'videoCurrent': '', 'rooms': [], 'chats': {},
        'events': [], 'notifRead': [], 'ai': [], 'memory': {'best': None}, 'math': {'best': 0},
    }


def load_progress(user_id):
    with db() as conn:
        row = conn.execute('SELECT data, rev FROM progress WHERE user_id = ?', (user_id,)).fetchone()
        xp = xp_total(conn, user_id)
        exams = exam_attempts_summary(conn, user_id)
    merged = default_progress()
    # Ýazgy ýok bolsa rev = 0: ilkinji ýazgy rev = 1 berýär, şeýlelikde köne
    # nusgadaky enjamyň rev = 0 bilen gaýtadan ýazmagy 409 berýär.
    rev = 0
    if row:
        try:
            data = json.loads(row['data'])
        except Exception:
            data = {}
        merged.update(data or {})
        rev = int(row['rev'] or 1)
    merged['xp'] = xp                 # XP — diňe serwerden (xp_events)
    merged['exams'] = exams           # synag netijeleri — diňe serwerden (exam_attempts)
    merged['rev'] = rev
    merged['enroll'] = _enroll_map(user_id)
    return merged


def _enroll_map(user_id):
    """Okuwçynyň kurs ýazgylary (enrollments tablisasyndan)."""
    with db() as conn:
        rows = conn.execute('SELECT * FROM enrollments WHERE user_id = ? ORDER BY id', (user_id,)).fetchall()
    return {r['course_id']: {'id': r['id'], 'teacher': r['teacher'], 'cls': r['cls'], 'clsId': r['cls_id'],
                            'time': r['time'], 'room': r['room'], 'at': r['created']} for r in rows}


def _course_info(conn, cid):
    """Kursyň (key/id) modul sany we esasy açarı."""
    row = _content_has(conn, 'course', cid)
    if not row:
        return None
    try:
        item = json.loads(row['data'])
    except Exception:
        item = {}
    return {'key': str(item.get('id') or row['key'] or row['id']),
            'modules': max(1, min(50, int(item.get('modules') or 0) or 1))}


def _as_list(value):
    return [str(x) for x in value] if isinstance(value, list) else []


def save_progress(user, data, rev=None):
    """Ösüşi saklaýar. `xp` we `exams` diňe serwerden; `rev` — optimistik barlag.

    - Müşderiden gelen `enroll` doly barlanýar (`_apply_enroll`) we diňe
      goşulýar — başga enjamda ýazylan ýazylmalary pozmaýar.
    - Deňeşdir-we-ýaz (`BEGIN IMMEDIATE`) → iki enjamyň bäsdeş ýazgysynda
      täze maglumat ýitmeýär (409 + serwer nusgasy gaýtarylýar).
    """
    user_id = int(user['id']) if isinstance(user, dict) else int(user)
    role = user.get('role') if isinstance(user, dict) else ''
    raw = dict(data) if isinstance(data, dict) else {}
    enroll = raw.pop('enroll', None)
    raw.pop('xp', None)       # müşderiden XP kabul edilmeýär
    raw.pop('exams', None)    # synag netijeleri kabul edilmeýär
    raw.pop('rev', None)
    clean = sanitize_progress(raw)
    if len(json.dumps(clean, ensure_ascii=False)) > cfg.PROGRESS_MAX_BYTES:
        raise ValueError('ösüş maglumaty örän uly')

    with db(immediate=True) as conn:
        old_row = conn.execute('SELECT data, rev FROM progress WHERE user_id = ?', (user_id,)).fetchone()
        cur_rev = int(old_row['rev'] or 1) if old_row else 0
        if old_row and rev is not None:
            try:
                client_rev = int(rev)
            except (TypeError, ValueError):
                client_rev = cur_rev
            if client_rev != cur_rev:
                # Başga enjamda täzelendi — seresap bolmaly (server nusgasy gaýtarylýar)
                return {'ok': False, 'conflict': True, 'rev': cur_rev, 'xp': xp_total(conn, user_id)}
        try:
            old_data = json.loads(old_row['data']) if old_row else {}
        except Exception:
            old_data = {}
        if not isinstance(old_data, dict):
            old_data = {}

        if isinstance(enroll, dict):
            _apply_enroll(conn, user_id, role, enroll)


        new_rev = (cur_rev + 1) if old_row else 1
        conn.execute(
            'INSERT INTO progress(user_id, data, updated, rev) VALUES (?, ?, ?, ?) '
            'ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated = excluded.updated, rev = excluded.rev',
            (user_id, json.dumps(clean, ensure_ascii=False), now_ms(), new_rev))
        conn.commit()
        return {'ok': True, 'rev': new_rev, 'xp': xp_total(conn, user_id)}


# ----------------------------------------------------------------------
# Ösüş dokumany: müşderiden gelen maglumatyň çäkleri we barlagy
# ----------------------------------------------------------------------
PROGRESS_LIST_MAX = 200
PROGRESS_VIDEO_MAX = 500
PROGRESS_COURSES_MAX = 200
PROGRESS_STR_MAX = 160
PROGRESS_DEPTH_MAX = 6

# Synp katalogy (courses.js → CLASS_OPTIONS bilen deň). Synp/mugallym
# maglumaty müşderiden däl, katalogdan alynýar.
CLASS_CATALOG = {
    'c-a': {'name': 'Synp A', 'time': '09:00 - 10:20', 'room': 'Room 1'},
    'c-b': {'name': 'Synp B', 'time': '11:00 - 12:20', 'room': 'Room 2'},
    'c-c': {'name': 'Synp C', 'time': '14:00 - 15:20', 'room': 'Room 3'},
    'c-on': {'name': 'Onlaýn synp', 'time': '18:00 - 19:20', 'room': 'Onlaýn'},
}


def _safe_int(value, lo, hi, default=0):
    try:
        n = int(value)
    except (TypeError, ValueError):
        return default
    return max(lo, min(hi, n))


def _int_list(value, lo, hi, limit):
    out = []
    if isinstance(value, list):
        for x in value[:limit]:
            try:
                n = int(x)
            except (TypeError, ValueError):
                continue
            if lo <= n <= hi:
                out.append(n)
    return sorted(set(out))


def _str_list(value, limit=PROGRESS_LIST_MAX, max_len=PROGRESS_STR_MAX):
    out = []
    if isinstance(value, list):
        for x in value[:limit]:
            s = str(x).strip()[:max_len]
            if s:
                out.append(s)
    return out


def _bounded(value, depth=0):
    """Näbelli meýdanlar üçin umumy çäk: uzynlyk, san we dereje."""
    if depth >= PROGRESS_DEPTH_MAX:
        return None
    if isinstance(value, str):
        return value[:2000]
    if isinstance(value, bool) or value is None or isinstance(value, (int, float)):
        return value
    if isinstance(value, list):
        return [_bounded(v, depth + 1) for v in value[:PROGRESS_LIST_MAX]]
    if isinstance(value, dict):
        out = {}
        for i, (k, v) in enumerate(value.items()):
            if i >= PROGRESS_LIST_MAX:
                break
            out[str(k)[:80]] = _bounded(v, depth + 1)
        return out
    return None


def sanitize_progress(data):
    """Ösüş dokumany: meýdanlaryň görnüşi we ölçegi çäklendirilýär.

    Näbelli meýdanlar pozulmaýar (köne müşderi bilen gabatlyk üçin), ýöne
    olar hem çäkli (uzynlyk/san/dereje). `xp`, `exams`, `rev`, `enroll`
    müşderiden kabul edilmeýär.
    """
    src = data if isinstance(data, dict) else {}
    out = {}
    for key, val in src.items():
        k = str(key)[:80]
        if k in ('xp', 'exams', 'rev', 'enroll'):
            continue
        if k == 'courses':
            courses = {}
            if isinstance(val, dict):
                for i, (cid, marks) in enumerate(val.items()):
                    if i >= PROGRESS_COURSES_MAX:
                        break
                    ck = str(cid).strip()[:80]
                    if ck:
                        courses[ck] = _int_list(marks, 0, 49, 60)
            out['courses'] = courses
        elif k in ('collection', 'events', 'rooms', 'notifRead'):
            out[k] = _str_list(val, PROGRESS_LIST_MAX, 120)
        elif k == 'video':
            video = {}
            if isinstance(val, dict):
                for i, (lid, info) in enumerate(val.items()):
                    if i >= PROGRESS_VIDEO_MAX:
                        break
                    if not isinstance(info, dict):
                        continue
                    lk = str(lid).strip()[:80]
                    if not lk:
                        continue
                    video[lk] = {'done': bool(info.get('done')),
                                 'at': _safe_int(info.get('at'), 0, 10 ** 14)}
            out['video'] = video
        elif k == 'videoCurrent':
            out['videoCurrent'] = str(val or '')[:80]
        elif k == 'quiz':
            v = val if isinstance(val, dict) else {}
            out['quiz'] = {'best': _safe_int(v.get('best'), 0, 100000),
                           'last': _safe_int(v.get('last'), 0, 100000),
                           'plays': _safe_int(v.get('plays'), 0, 100000)}
        elif k == 'memory':
            v = val if isinstance(val, dict) else {}
            best = v.get('best')
            out['memory'] = {'best': None if best is None else _safe_int(best, 0, 100000)}
        elif k == 'math':
            v = val if isinstance(val, dict) else {}
            out['math'] = {'best': _safe_int(v.get('best'), 0, 1000)}
        elif k == 'ai':
            hist = []
            if isinstance(val, list):
                for item in val[-80:]:
                    if isinstance(item, dict):
                        hist.append({'from': 'user' if item.get('from') == 'user' else 'bot',
                                     'text': str(item.get('text') or '')[:2000]})
            out['ai'] = hist
        else:
            out[k] = _bounded(val)
    return out


def _apply_enroll(conn, user_id, role, enroll):
    """Müşderiniň iberen ýazylmalaryny barlap goşýar (add-only — pozmaýar).

    - Diňe okuwçy özüni kursa ýazyp biler (personel üçin ýazylma kod arkaly bolýar).
    - Kurs bar bolmaly; mugallym şol kursuň `teachers` sanawyndan bolmaly;
      synp katalogdaky `clsId` bolmaly (`cls/time/room` katalogdan alynýar).
    - Bar bolan ýazylma pozulmaýar — ýazgylary diňe admin pozup bilýär.
    """
    if role != 'student':
        return 0
    now = now_ms()
    added = 0
    for cid, e in list(enroll.items())[:40]:
        if not isinstance(e, dict):
            continue
        info = _course_info(conn, str(cid))
        crow = _content_has(conn, 'course', str(cid))
        if not info or not crow:
            continue
        try:
            citem = json.loads(crow['data'])
        except Exception:
            citem = {}
        teachers = [str(t).strip() for t in (citem.get('teachers') or []) if str(t).strip()]
        teacher = str(e.get('teacher') or '').strip()[:80]
        if teachers:
            if teacher not in teachers:
                continue
        elif not teacher:
            teacher = 'Mugallym'
        cls_id = str(e.get('clsId') or '').strip()[:40]
        if cls_id:
            cls = CLASS_CATALOG.get(cls_id)
            if not cls:
                continue
        else:
            # Köne müşderi: synp kody ýok — diňe tekst meýdanlary çäkli kabul edilýär
            cls = {'name': str(e.get('cls') or '')[:60], 'time': str(e.get('time') or '')[:40],
                   'room': str(e.get('room') or '')[:40]}
            cls_id = ''
        existed = conn.execute('SELECT 1 FROM enrollments WHERE user_id = ? AND course_id IN (?, ?)',
                               (user_id, str(cid), info['key'])).fetchone()
        conn.execute(
            'INSERT INTO enrollments(user_id, course_id, teacher, cls, cls_id, time, room, created) '
            'VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(user_id, course_id) DO UPDATE SET '
            'teacher = excluded.teacher, cls = excluded.cls, cls_id = excluded.cls_id, '
            'time = excluded.time, room = excluded.room',
            (user_id, info['key'], teacher, cls['name'], cls_id, cls['time'], cls['room'], now))
        if not existed:
            xp_insert(conn, user_id, 'enroll:' + info['key'], 'enroll', XP_AMOUNTS['enroll'], info['key'])
            added += 1
    return added


# ----------------------------------------------------------------------
# Ýoklama (gatnaşyk) — diňe hakyky bellikler (demo ýazgy döredilmeýär)
# ----------------------------------------------------------------------
ATT_SEED_LOCK = threading.Lock()

def seed_attendance(user_id, email):
    """Täze okuwçy üçin kesgitli (deterministik) nusgaly ýoklama taryhy."""
    state = (sum(ord(ch) for ch in email) * 31 + user_id * 17) % 2147483647 or 7

    def nxt():
        nonlocal state
        state = (state * 1103515245 + 12345) & 0x7fffffff
        return state

    rows = []
    now = time.time()
    for i in range(1, 13):
        day = time.strftime('%Y-%m-%d', time.localtime(now - i * 3 * 86400))
        course = ATT_COURSES[nxt() % len(ATT_COURSES)]
        r = nxt() % 10
        status = 'present' if r < 6 else ('late' if r == 6 else ('absent' if r == 7 else ('excused' if r == 8 else 'present')))
        rows.append((user_id, course, day, status, '', 0, now_ms()))
    with db() as conn:
        conn.executemany(
            'INSERT INTO attendance(user_id, course, date, status, note, marked_by, created) '
            'VALUES (?, ?, ?, ?, ?, ?, ?)', rows)
        conn.commit()
    return rows


def attendance_rows(user_id):
    with db() as conn:
        rows = conn.execute(
            'SELECT * FROM attendance WHERE user_id = ? ORDER BY date DESC, id DESC', (user_id,)).fetchall()
    return [{'id': r['id'], 'course': r['course'], 'date': r['date'],
             'status': r['status'], 'note': r['note']} for r in rows]


def ensure_attendance(user_id, email, role):
    """Diňe hakyky ýoklama ýazgylaryny gaýtarýar (demo/nusgaly ýazgy döredilmeýär).

    Öň täze okuwça 12 sany toslamaly ýazgy goşulýardy — indi sebitde (real) maglumat
    diňe mugallymyň belligi ýa-da canly sessiýa (QR/kod) arkaly döredilýär.
    """
    return attendance_rows(user_id)


# ----------------------------------------------------------------------
# Canly ýoklama sessiýasy (attendance mody): kod/QR + konum barlagy
# ----------------------------------------------------------------------
ATT_GEO_DEFAULT_M = 80
ATT_GEO_MIN_M = 10
ATT_GEO_MAX_M = 5000
ATT_LATE_AFTER_MS = 10 * 60 * 1000      # başlangyçdan 10 minutdan soň «giç»
ATT_SESSION_MAX_MIN = 480               # iň köp 8 sagat
ATT_EARLY_MS = 5 * 60 * 1000            # başlamazdan 5 minut öň hem belläp bolýar
ATT_CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'


def haversine_m(lat1, lng1, lat2, lng2):
    """Iki nokat aralygyndaky uzaklyk (metr).

    Koordinatalar hökman dogry aralykda bolmaly (giňlik -90..90, uzunlyk
    -180..180) we sonly (NaN/Infinity kabul edilmeýär). Näsazlyk bolsa -1 —
    bu «hasap edip bolmady» diýmekdir, hiç haçan «0 metr» däl.
    """
    pair1 = valid.coords_pair(lat1, lng1)
    pair2 = valid.coords_pair(lat2, lng2)
    if pair1 is None or pair2 is None:
        return -1
    try:
        r = 6371000.0
        p1, p2 = math.radians(pair1[0]), math.radians(pair2[0])
        dp = p2 - p1
        dl = math.radians(pair2[1] - pair1[1])
        a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
        dist = 2 * r * math.asin(min(1.0, math.sqrt(a)))
        if not math.isfinite(dist):
            return -1
        return int(round(dist))
    except (TypeError, ValueError):
        return -1


def normalize_att_code(raw):
    """'att k7m 2qp' → 'K7M2QP' (diňe harplar/sanlar, uly harp)."""
    return re.sub(r'[^A-Z0-9]', '', str(raw or '').upper())


def new_att_code(conn):
    for _ in range(60):
        code = ''.join(secrets.choice(ATT_CODE_CHARS) for _ in range(6))
        if not conn.execute('SELECT 1 FROM att_sessions WHERE code = ?', (code,)).fetchone():
            return code
    raise ValueError('Att kod generasiýasy başartmady')


def row_att_session(row, now=None):
    now = now_ms() if now is None else now
    starts, ends = int(row['starts']), int(row['ends'])
    status = row['status']
    if status == 'open' and ends < now:
        state = 'expired'
    elif status == 'open' and starts - ATT_EARLY_MS > now:
        state = 'scheduled'
    else:
        state = status
    return {
        'id': row['id'], 'code': row['code'], 'courseId': row['course_id'],
        'courseTitle': row['course_title'], 'cls': row['cls'] or '', 'clsId': row['cls_id'] or '',
        'teacherId': row['teacher_id'], 'teacherName': row['teacher_name'] or '',
        'date': row['date'], 'starts': starts, 'ends': ends,
        'minutesLeft': max(0, int((ends - now) / 60000)),
        'geoOn': bool(row['geo_on']), 'lat': row['lat'], 'lng': row['lng'],
        'radiusM': int(row['radius_m'] or ATT_GEO_DEFAULT_M),
        'status': status, 'state': state, 'closedAt': row['closed_at'], 'created': row['created'],
    }


# ----------------------------------------------------------------------
# HTTP / API / WebSocket işleyicisi
# ----------------------------------------------------------------------
websocket_svc.bind_dependencies(globals())
bind_api_globals(globals(), auth_api, uploads_api, courses_api, attendance_api,
                 exams_api, admin_api, chat_api)

class Handler(auth_api.AuthAPI, uploads_api.UploadAPI, courses_api.CourseAPI,
                attendance_api.AttendanceAPI, exams_api.ExamAPI, admin_api.AdminAPI,
                chat_api.ChatAPI, SimpleHTTPRequestHandler):
    # PWA manifesti üçin dogry MIME (Pythonyň map-ynda ýok)
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        '.webmanifest': 'application/manifest+json',
    }
    # Statik faýllar üçin ak sanaw (allowlist): diňe portal faýllary berilýär.
    # `.local.json`, `seed.json`, `.py`, `.md`, `.sh`, `deploy/`, `tools/`, `.git/`... berilmeýär.
    STATIC_EXT = ('.html', '.js', '.css', '.webmanifest', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg',
                  '.ico', '.pdf', '.mp4', '.webm', '.mp3', '.ogg', '.wav', '.woff', '.woff2', '.ttf')
    STATIC_DIRS = ('icons/', 'img/', 'video/', 'books/')
    STATIC_ROOT_FILES = ('index.html', 'welcome.html', 'login.html', 'manifest.webmanifest', 'sw.js', 'app.js', 'style.css',
                         'courses.js', 'books.js', 'qr.js', 'boot.js', 'mobmenu.js',
                         'app-core.js', 'app-courses.js', 'app-learning.js', 'app-ai-chat-events.js',
                         'app-search-admin.js', 'app-content.js', 'app-attendance.js', 'app-auth.js', 'app-dashboard.js', 'app-chat-tools.js',
                         'app-attendance-pwa.js')
    # CSP: skriptler diňe daşky faýllardan (`'self'`) — inline <script> ýok,
    # `unsafe-inline` ýa-da `unsafe-eval` ulanylmaýar. Stil atributlary
    # (`style="..."`, app.js-de döredilýär) üçin `style-src`-da `'unsafe-inline'`
    # häzirlikçe galýar (geljekde CSS klaslaryna geçiriljek).
    CSP = ("default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; "
           "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
           "font-src 'self' https://fonts.gstatic.com data:; script-src 'self'; "
           "connect-src 'self'; frame-src 'self'; worker-src 'self'; object-src 'none'; "
           "base-uri 'self'; form-action 'self'; frame-ancestors 'self'")

    @classmethod
    def _static_allowed(cls, rel):
        rel = str(rel or '').lstrip('/')
        if not rel or rel == '.':
            return True
        if rel in cls.STATIC_ROOT_FILES or rel in {'home.html', 'teacher.html', 'courses.html', 'course.html', 'library.html', 'book.html', 'exams.html', 'exam.html', 'attendance.html', 'videos.html', 'ai.html', 'chats.html', 'room.html', 'notifications.html', 'map.html', 'games.html', 'events.html', 'event.html', 'search.html'} or re.match(r'^(index[1-9]|dizayn)\.html
            return True
        low = rel.lower()
        if low.startswith('.') or '..' in rel.split('/'):
            return False
        for bad in ('.py', '.log', '.bak', '.sh', '.md', '.mjs', '.pyc', '.sqlite', '.env', '.txt', '.json'):
            if low.endswith(bad):
                return False
        for d in cls.STATIC_DIRS:
            if rel.startswith(d):
                return low.endswith(cls.STATIC_EXT)
        return False

    def translate_path(self, path):
        # Her görünüm kendi .html adresini kullanır; içerik ortak index kabuğundan sunulur.
        requested = urlparse(path).path.rsplit('/', 1)[-1].lower()
        virtual_pages = {
            'home.html', 'teacher.html', 'courses.html', 'course.html', 'library.html',
            'book.html', 'exams.html', 'exam.html', 'attendance.html', 'videos.html',
            'ai.html', 'chats.html', 'room.html', 'notifications.html', 'map.html',
            'games.html', 'events.html', 'event.html', 'search.html'
        }
        if requested in virtual_pages:
            path = '/index.html'
        return super().translate_path(path)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    # ---------- ortak yardımcılar ----------
    def log_message(self, fmt, *args):
        # Sorag setirindäki token/kod loga düşmez (`?token=...` arassalanýar)
        applog.info('http', ip=self._client_ip(), msg=applog.redact(fmt % args)[:300])

    def _client_ip(self):
        """Müşderiniň IP-si. Yzky proksi (nginx) ynamly bolsa X-Forwarded-For okalýar.

        Başga halda başlyk diňe öz IP-mizi aýdýar (spoof edip çäklendirijini
        aýlanyp geçip bolmaz).
        """
        if cfg.TRUST_PROXY:
            xff = self.headers.get('X-Forwarded-For') or ''
            if xff:
                last = xff.split(',')[-1].strip()
                if last:
                    return last[:64]
        try:
            return self.client_address[0] if self.client_address else ''
        except Exception:
            return ''

    def address_string(self):
        return self._client_ip()

    def _send_json(self, status, obj, clear_media_cookie=False):
        self._api_status = int(status)
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        token = (obj.get('token') if isinstance(obj, dict) else '') or self._token()
        if clear_media_cookie:
            self.send_header(
                'Set-Cookie',
                'bilim_media_token=; Path=/uploads/; Max-Age=0; HttpOnly; SameSite=Lax',
            )
        elif token and int(status) < 400:
            cookie = (
                'bilim_media_token=%s; Path=/uploads/; Max-Age=%d; HttpOnly; SameSite=Lax'
                % (token, max(1, cfg.SESSION_TTL_MS // 1000))
            )
            proto = (self.headers.get('X-Forwarded-Proto') or '').split(',')[0].strip().lower()
            if cfg.IS_PRODUCTION or proto == 'https':
                cookie += '; Secure'
            self.send_header('Set-Cookie', cookie)
        self.end_headers()
        try:
            self.wfile.write(body)
        except Exception:
            pass

    def _read_json(self):
        """JSON göwdüni howpsuz okap, DICT gaýtarýar."""
        # Reject ambiguous framing instead of silently treating malformed
        # Content-Length as an empty request body (request-smuggling defense).
        if self.headers.get('Transfer-Encoding'):
            raise ValueError('Transfer-Encoding desteklenmeýär')
        lengths = self.headers.get_all('Content-Length') or []
        if len(lengths) > 1:
            raise ValueError('Content-Length gaýtalandy')
        if not lengths:
            return {}
        raw_length = str(lengths[0]).strip()
        if not raw_length or not raw_length.isdigit():
            raise ValueError('Content-Length nädogry')
        length = int(raw_length)
        if length > cfg.MAX_BODY_BYTES:
            raise PayloadTooLarge('göwde örän uly')
        if length == 0:
            return {}
        content_type = (self.headers.get('Content-Type') or '').split(';', 1)[0].strip().lower()
        if content_type != 'application/json' and not (
                content_type.startswith('application/') and content_type.endswith('+json')):
            raise ValueError('Content-Type application/json bolmaly')
        raw = self.rfile.read(length)
        if len(raw) != length:
            raise ValueError('göwde doly iberilmedi')
        try:
            data = json.loads(raw.decode('utf-8'))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ValueError('invalid json')
        if not isinstance(data, dict):
            raise ValueError('obýekt gerek')
        return data

    def _token(self):
        auth = self.headers.get('Authorization') or ''
        if auth.lower().startswith('bearer '):
            return auth[7:].strip()
        return ''

    def _user(self):
        return user_for_token(self._token())

    def _require_user(self):
        user = self._user()
        if not user:
            self._send_json(401, {'error': 'giriş talap edilýär'})
        return user

    def _media_cookie_token(self):
        """Read the HttpOnly, path-scoped cookie used only for uploaded media."""
        for part in (self.headers.get('Cookie') or '').split(';'):
            key, sep, value = part.strip().partition('=')
            if sep and key == 'bilim_media_token':
                return value.strip()
        return ''

    def _serve_upload(self, fname, head_only=False):
        """Serve a stored upload only to its owner or an authenticated content viewer."""
        if not re.fullmatch(r'[0-9a-f]{20}\.[a-z0-9]{1,8}', str(fname or '')):
            return self.send_error(404, 'Not Found')
        token = self._media_cookie_token()
        user = user_for_token(token) if token else None
        if not user:
            return self.send_error(401, 'Authentication Required')

        with db() as conn:
            row = conn.execute(
                'SELECT user_id, name, mime, size FROM uploads WHERE fname = ?',
                (fname,),
            ).fetchone()
            if not row:
                return self.send_error(404, 'Not Found')
            allowed = (
                int(row['user_id']) == int(user['id'])
                or user.get('role') in ('owner', 'admin')
            )
            if not allowed:
                marker = 'uploads/' + fname
                references = conn.execute(
                    'SELECT id, kind, key, owner_id FROM content WHERE instr(data, ?) > 0',
                    (marker,),
                ).fetchall()
                for content_ref in references:
                    if content_ref['kind'] != 'exam':
                        allowed = True
                        break
                    if user.get('role') in ('owner', 'admin'):
                        allowed = True
                        break
                    if user.get('role') == 'student':
                        allowed = bool(conn.execute(
                            "SELECT 1 FROM exam_attempts WHERE user_id = ? AND exam_key IN (?, ?) "
                            "AND status IN ('open', 'done') LIMIT 1",
                            (user['id'], str(content_ref['key'] or ''), str(content_ref['id'])),
                        ).fetchone())
                    else:
                        shared = content_shared_with(conn, content_ref['id'], user['id'])
                        allowed = (
                            (content_ref['owner_id'] is not None
                             and int(content_ref['owner_id']) == int(user['id']))
                            or bool(shared)
                        )
                    if allowed:
                        break
            if not allowed:
                return self.send_error(404, 'Not Found')

        path = os.path.realpath(os.path.join(UPLOAD_DIR, fname))
        root = os.path.realpath(UPLOAD_DIR)
        if os.path.commonpath((root, path)) != root or not os.path.isfile(path):
            return self.send_error(404, 'Not Found')
        size = os.path.getsize(path)
        start, end, status = 0, size - 1, 200
        range_header = self.headers.get('Range')
        if range_header:
            match = RANGE_RE.fullmatch(range_header.strip())
            if not match or size <= 0 or not (match.group(1) or match.group(2)):
                self.send_response(416)
                self.send_header('Content-Range', 'bytes */%d' % size)
                self.send_header('Content-Length', '0')
                self.end_headers()
                return
            first, last = match.groups()
            if not first:
                suffix = int(last)
                if suffix <= 0:
                    self.send_response(416)
                    self.send_header('Content-Range', 'bytes */%d' % size)
                    self.send_header('Content-Length', '0')
                    self.end_headers()
                    return
                start, end = max(0, size - suffix), size - 1
            else:
                start = int(first)
                end = int(last) if last else size - 1
            if start >= size or start > end:
                self.send_response(416)
                self.send_header('Content-Range', 'bytes */%d' % size)
                self.send_header('Content-Length', '0')
                self.end_headers()
                return
            end = min(end, size - 1)
            status = 206

        length = max(0, end - start + 1)
        self.send_response(status)
        self.send_header('Content-Type', str(row['mime'] or self.guess_type(path)))
        self.send_header('Content-Length', str(length))
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Cache-Control', 'private, no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        if status == 206:
            self.send_header('Content-Range', 'bytes %d-%d/%d' % (start, end, size))
        self.end_headers()
        if head_only or length <= 0:
            return
        try:
            with open(path, 'rb') as fh:
                fh.seek(start)
                remaining = length
                while remaining:
                    chunk = fh.read(min(65536, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            return

    # ---------- statik dosyalar (Range destekli) ----------
    def send_head(self):
        self._range_len = None
        path = self.translate_path(self.path)
        # Kodyň, maglumat bazasynyň, açarlaryň (.local.json) we `.git`-iň üstünden okalmazlygy
        rel = os.path.relpath(path, ROOT).replace(os.sep, '/')
        if rel.startswith('..'):
            rel = ''
        if not self._static_allowed(rel):
            self.send_error(404, 'Not Found')
            return None
        header = self.headers.get('Range')
        if not header or os.path.isdir(path) or not os.path.exists(path):
            return super().send_head()
        match = RANGE_RE.match(header.strip())
        if not match:
            return super().send_head()
        size = os.path.getsize(path)
        start = int(match.group(1)) if match.group(1) else 0
        end = int(match.group(2)) if match.group(2) else size - 1
        if start >= size or start > end:
            self.send_error(416, 'Requested Range Not Satisfiable')
            return None
        end = min(end, size - 1)
        length = end - start + 1
        handle = open(path, 'rb')
        handle.seek(start)
        self._range_len = length
        self.send_response(206)
        self.send_header('Content-Type', self.guess_type(path))
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Range', 'bytes %d-%d/%d' % (start, end, size))
        self.send_header('Content-Length', str(length))
        self.end_headers()
        return handle

    def copyfile(self, source, outputfile):
        remaining = getattr(self, '_range_len', None)
        if remaining is None:
            return super().copyfile(source, outputfile)
        while remaining > 0:
            chunk = source.read(min(65536, remaining))
            if not chunk:
                break
            outputfile.write(chunk)
            remaining -= len(chunk)

    def end_headers(self):
        if self.headers.get('Range') is None:
            self.send_header('Accept-Ranges', 'bytes')
        # HTML/CSS/JS: brauzer hemişe täzeden barlar (täzelikden soň köne faýl galmaz)
        path = urlparse(self.path).path
        if path.endswith('/'):
            path += 'index.html'
        ext = os.path.splitext(path)[1].lower()
        if not path.startswith('/api/') and ext in ('.html', '.js', '.css', '.webmanifest') \
                and self.headers.get('Upgrade') is None:
            self.send_header('Cache-Control', 'no-cache')
        # Howpsuzlyk başlyklary (ähli jogap üçin; WebSocket el sıkışmasynda goşulmaýar)
        if self.headers.get('Upgrade') is None:
            try:
                self.send_header('X-Content-Type-Options', 'nosniff')
                self.send_header('X-Frame-Options', 'SAMEORIGIN')
                self.send_header('Referrer-Policy', 'same-origin')
                self.send_header('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=(self)')
                self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
                if self.headers.get('Range') is None:
                    self.send_header('Content-Security-Policy', self.CSP)
                # HTTPS arkasynda (proksi ýa-da göni TLS): HSTS
                if cfg.IS_PRODUCTION or cfg.TRUST_PROXY:
                    proto = (self.headers.get('X-Forwarded-Proto') or '').split(',')[0].strip().lower()
                    if proto == 'https':
                        self.send_header('Strict-Transport-Security',
                                         'max-age=31536000; includeSubDomains')
            except Exception:
                pass
        super().end_headers()

    # ---------- yönlendirme ----------
    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/uploads/'):
            return self._serve_upload(parsed.path[len('/uploads/'):])
        if parsed.path == '/ws':
            return self.ws_handshake(parsed)
        if parsed.path.startswith('/api/'):
            return self.api('GET', parsed)
        return super().do_GET()

    def do_HEAD(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/uploads/'):
            return self._serve_upload(parsed.path[len('/uploads/'):], head_only=True)
        return super().do_HEAD()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/'):
            return self.api('POST', parsed)
        self._send_json(404, {'error': 'not found'})

    def do_PUT(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/'):
            return self.api('PUT', parsed)
        self._send_json(404, {'error': 'not found'})

    def do_PATCH(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/'):
            return self.api('PATCH', parsed)
        self._send_json(404, {'error': 'not found'})

    def do_DELETE(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/'):
            return self.api('DELETE', parsed)
        self._send_json(404, {'error': 'not found'})

    # ---------- REST API ----------
    def api(self, method, parsed):
        path = parsed.path
        self._api_status = 0
        t0 = time.time()
        try:
            if path == '/api/health' and method == 'GET':
                # Saglyk barlagy: içerki sazlamalar (AI açar bar/ýok, model, e-poçta
                # ýagdaýy, mazmun sanawy) buýda görkezilmeýär — diňe hyzmatyň işleýändigi.
                # Otag atlary `/api/rooms`-da eýýäm açyk, şonuň üçin zyýany ýok.
                return self._send_json(200, {'ok': True, 'time': now_ms(), 'version': APP_VERSION,
                                             'rooms': list(content_rooms().keys())})

            if path == '/api/ai' and method == 'POST':
                return self.api_ai()

            if path == '/api/upload' and method == 'POST':
                return self.api_upload()

            if path == '/api/auth' and method == 'POST':
                return self.api_auth()

            if path == '/api/auth/verify' and method == 'POST':
                return self.api_auth_verify()

            if path == '/api/auth/code' and method == 'POST':
                return self.api_auth_code()

            if path == '/api/logout' and method == 'POST':
                token = self._token()
                who = user_for_token(token) if token else None
                if token:
                    with db() as conn:
                        conn.execute('DELETE FROM sessions WHERE token = ?', (token,))
                        conn.commit()
                    if who:
                        # Ulanylmadyk WS biletleri hem ýatyrylýar
                        with db() as conn:
                            ws_tickets.revoke_for_user(conn, who['id'])
                log_activity(who, 'auth.logout', 'user', (who or {}).get('email', ''),
                             {}, self._client_ip())
                return self._send_json(200, {'ok': True}, clear_media_cookie=True)

            if path == '/api/progress/start' and method == 'POST':
                return self.api_progress_start()
            if path == '/api/progress/complete' and method == 'POST':
                return self.api_progress_complete()
            if path == '/api/ws/ticket' and method == 'POST':
                return self.api_ws_ticket()

            if path == '/api/me' and method == 'GET':
                user = self._require_user()
                if not user:
                    return
                return self._send_json(200, {'user': row_user(user), 'data': load_progress(user['id'])})

            if path == '/api/data':
                user = self._require_user()
                if not user:
                    return
                if method == 'GET':
                    return self._send_json(200, load_progress(user['id']))
                if method == 'PUT':
                    payload = self._read_json()
                    if not isinstance(payload, dict):
                        return self._send_json(400, {'error': 'obýekt gerek'})
                    merged = default_progress()
                    merged.update(payload)
                    # `enroll` haty iberilmedik bolsa — ýazylmalara degilmeýär (öňki ýaly galýar)
                    if 'enroll' not in payload:
                        merged['enroll'] = None
                    res = save_progress(user, merged, rev=payload.get('rev'))
                    if isinstance(res, dict) and res.get('conflict'):
                        # Başga enjamda täzelendi — 409 + server nusgasy
                        data = load_progress(user['id'])
                        return self._send_json(409, {'error': 'Başga enjamda täzelendi',
                                                     'conflict': True, 'data': data})
                    log_activity(user, 'data.save', 'progress', user['id'],
                                 {'xp': (res or {}).get('xp', 0),
                                  'courses': len(merged.get('courses') or {}),
                                  'videos': len(merged.get('video') or {})},
                                 self._client_ip())
                    return self._send_json(200, {'ok': True, 'xp': (res or {}).get('xp', 0),
                                                 'rev': (res or {}).get('rev', 1)})

            if path == '/api/courses/teachers' and method == 'GET':
                return self.api_course_teachers()
            if path == '/api/courses':
                if method == 'GET':
                    return self.api_courses()
                if method == 'POST':
                    return self.api_course_create()
            match = re.match(r'^/api/courses/([A-Za-z0-9_-]+)$', path)
            if match and method == 'DELETE':
                return self.api_course_delete(match.group(1))

            if path == '/api/events':
                if method == 'GET':
                    return self.api_events()
                if method == 'POST':
                    return self.api_event_create()
            match = re.match(r'^/api/events/([A-Za-z0-9_-]+)$', path)
            if match and method == 'DELETE':
                return self.api_event_delete(match.group(1))

            if path == '/api/rooms' and method == 'GET':
                return self.api_rooms()
            if path == '/api/rooms/messages' and method == 'GET':
                return self.api_room_messages(parsed)
            if path == '/api/rooms/join' and method == 'POST':
                return self.api_room_member(True)
            if path == '/api/rooms/leave' and method == 'POST':
                return self.api_room_member(False)

            if path == '/api/attendance':
                if method == 'GET':
                    return self.api_attendance()
                if method == 'POST':
                    return self.api_attendance_add()
            match = re.match(r'^/api/attendance/(\d+)$', path)
            if match and method == 'DELETE':
                return self.api_attendance_delete(int(match.group(1)))

            if path == '/api/attendance/active' and method == 'GET':
                return self.api_att_active()
            if path == '/api/attendance/checkin' and method == 'POST':
                return self.api_att_checkin()
            if path == '/api/attendance/sessions':
                if method == 'GET':
                    return self.api_att_sessions(parsed)
                if method == 'POST':
                    return self.api_att_session_create()
            match = re.match(r'^/api/attendance/sessions/(\d+)$', path)
            if match and method in ('PATCH', 'PUT'):
                return self.api_att_session_update(int(match.group(1)))
            match = re.match(r'^/api/attendance/sessions/(\d+)/mark$', path)
            if match and method == 'POST':
                return self.api_att_session_mark(int(match.group(1)))

            if path == '/api/perms' and method == 'GET':
                return self.api_perms()

            if path == '/api/users/summary' and method == 'GET':
                return self.api_users_summary()

            if path == '/api/diag' and method == 'POST':
                return self.api_diag()

            if path == '/api/enroll/code' and method == 'POST':
                return self.api_enroll_code()

            if path == '/api/auth/access' and method == 'POST':
                return self.api_auth_access()

            if path == '/api/admin/users' and method == 'GET':
                return self.api_admin_users(parsed)

            if path == '/api/admin/role' and method == 'POST':
                return self.api_admin_role()

            if path == '/api/admin/user/perms' and method == 'POST':
                return self.api_admin_user_perms()

            if path == '/api/admin/logs' and method == 'GET':
                return self.api_admin_logs(parsed)

            if path == '/api/content' and method == 'GET':
                return self.api_content()

            # ---------- Synaglar (serwer taraply) ----------
            match = re.match(r'^/api/exams/attempt/(\d+)/answer$', path)
            if match and method == 'POST':
                return self.api_exam_answer(int(match.group(1)))
            match = re.match(r'^/api/exams/attempt/(\d+)/finish$', path)
            if match and method == 'POST':
                return self.api_exam_finish(int(match.group(1)))
            match = re.match(r'^/api/exams/([A-Za-z0-9_-]+)/start$', path)
            if match and method == 'POST':
                return self.api_exam_start()

            if path == '/api/xp/history' and method == 'GET':
                return self.api_xp_history()
            if path == '/api/ranking' and method == 'GET':
                return self.api_ranking()
            if path == '/api/admin/xp' and method == 'GET':
                return self.api_admin_xp(parsed)

            if path == '/api/admin/content' and method == 'POST':
                return self.api_admin_content_create()
            match = re.match(r'^/api/admin/content/(\d+)$', path)
            if match and method in ('PUT', 'DELETE'):
                return self.api_admin_content_item(int(match.group(1)), method)
            match = re.match(r'^/api/admin/content/(\d+)/share(?:/(\d+))?$', path)
            if match and method in ('GET', 'POST', 'DELETE'):
                return self.api_admin_content_share(
                    int(match.group(1)), int(match.group(2)) if match.group(2) else None, method)

            if path == '/api/admin/attendance' and method == 'GET':
                return self.api_admin_attendance(parsed)

            if path == '/api/admin/enrollments' and method == 'GET':
                return self.api_admin_enrollments()
            match = re.match(r'^/api/admin/enrollments/(\d+)$', path)
            if match and method == 'DELETE':
                return self.api_admin_enrollment_delete(int(match.group(1)))

            if path == '/api/admin/codes':
                if method == 'GET':
                    return self.api_admin_codes()
                if method == 'POST':
                    return self.api_admin_code_create()
            match = re.match(r'^/api/admin/codes/(\d+)$', path)
            if match and method == 'DELETE':
                return self.api_admin_code_revoke(int(match.group(1)))

            if path == '/api/profile' and method == 'POST':
                return self.api_profile()

            return self._send_json(404, {'error': 'not found'})
        except PayloadTooLarge as exc:
            return self._send_json(413, {'error': str(exc) or 'göwde örän uly'})
        except ValueError as exc:
            return self._send_json(400, {'error': str(exc)})
        except Exception as exc:  # noqa: BLE001
            # Içerki maglumatlar (traceback, ýollar) müşderä iberilmeýär — diňe loga ýazylýar
            applog.error('api.exception', method=method, path=applog.clean_path(path),
                         status=500, ms=int((time.time() - t0) * 1000),
                         error_type=type(exc).__name__, error=applog.redact(repr(exc))[:300],
                         ip=self._client_ip())
            return self._send_json(500, {'error': 'Serwerde säwlik boldy'})
        finally:
            if self._api_status:
                ms = int((time.time() - t0) * 1000)
                applog.info('api', method=method, path=applog.clean_path(path),
                            status=self._api_status, ms=ms, ip=self._client_ip())
                if ms > 1500:
                    applog.warn('api.slow', method=method, path=applog.clean_path(path), ms=ms)

    # ---------- Faýl ýükleme (surat, wideo, ses, resminama) ----------
# Başlatma
# ----------------------------------------------------------------------
def _server_class(host):
    """HOST IPv6 adresi ise ('::', '::1', …) AF_INET6 ile dinle; '::' iki aileyi de kabul eder."""
    class _Server(ThreadingHTTPServer):
        address_family = socket.AF_INET6 if ':' in host else socket.AF_INET
        allow_reuse_address = True

        def server_bind(self):
            if self.address_family == socket.AF_INET6 and host in ('::', ''):
                try:
                    self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
                except OSError:
                    pass
            super().server_bind()
    return _Server


def check_config():
    """Önümçilik režiminde hökmany sazlamalaryň barlagy.

    Ýetmezçilik bar bolsa önümçilikde serwer BAŞLAMAÝAR (ýalňyşlyk bilen
    işläp duran howpsuz däl tertibe düşmez). Işläp döredilişde bolsa diňe
    duýduryş berilýär.
    """
    problems = cfg.production_problems(MAIL_ENABLED, OWNER_EMAILS)
    if problems and cfg.IS_PRODUCTION:
        for p in problems:
            sys.stderr.write('[BILIM] ERROR: %s\n' % p)
        raise SystemExit('Önümçilik režiminde konfigurasiýa doly däl (BILIM_ENV=production). '
                         'Serwer başlamaýar — sazlamalary düzediň ýa-da BILIM_ENV=development goýuň.')
    for p in problems:
        applog.warn('config.warning', msg=p)


def start_background_jobs(stop_event):
    """Arka fondaky işler: köne rate-limit/sessiýa hatlaryny arassalamak, WS ýürek urgusy."""
    def _cleanup_loop():
        while not stop_event.wait(300):
            try:
                with db() as conn:
                    RateLimiter.cleanup(conn, max(AUTH_RL_WINDOW, 15 * 60 * 1000))
                    session_store.purge_expired(conn)
                    ws_tickets.purge(conn)
                    conn.execute('DELETE FROM progress_sessions WHERE expires < ?', (now_ms(),))
                    conn.commit()
            except Exception as exc:  # noqa: BLE001
                applog.warn('jobs.cleanup_error', error=applog.redact(repr(exc))[:200])

    threading.Thread(target=_cleanup_loop, name='bilim-cleanup', daemon=True).start()
    threading.Thread(target=ws_heartbeat_loop, args=(stop_event,), name='bilim-ws-heartbeat', daemon=True).start()


def main():
    check_config()
    init_db()
    stop_event = threading.Event()
    start_background_jobs(stop_event)
    server = _server_class(HOST)((HOST, PORT), Handler)
    server.daemon_threads = True
    applog.info('server.start', host=HOST, port=PORT, env=cfg.ENVIRONMENT, trust_proxy=cfg.TRUST_PROXY,
                db=os.path.basename(DB_PATH), version=APP_VERSION,
                mail=bool(MAIL_ENABLED), ai=bool(AI_KEY))
    print('BILIM serweri yayında → http://localhost:%d' % PORT)
    print('API: /api/health · WebSocket: /ws · DB: %s' % DB_PATH)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nSerwer durduruldy.')
    finally:
        stop_event.set()
        server.server_close()


if __name__ == '__main__':
    main()
, rel):
            return True
        low = rel.lower()
        if low.startswith('.') or '..' in rel.split('/'):
            return False
        for bad in ('.py', '.log', '.bak', '.sh', '.md', '.mjs', '.pyc', '.sqlite', '.env', '.txt', '.json'):
            if low.endswith(bad):
                return False
        for d in cls.STATIC_DIRS:
            if rel.startswith(d):
                return low.endswith(cls.STATIC_EXT)
        return False

    def translate_path(self, path):
        # Her görünüm kendi .html adresini kullanır; içerik ortak index kabuğundan sunulur.
        requested = urlparse(path).path.rsplit('/', 1)[-1].lower()
        virtual_pages = {
            'home.html', 'teacher.html', 'courses.html', 'course.html', 'library.html',
            'book.html', 'exams.html', 'exam.html', 'attendance.html', 'videos.html',
            'ai.html', 'chats.html', 'room.html', 'notifications.html', 'map.html',
            'games.html', 'events.html', 'event.html', 'search.html'
        }
        if requested in virtual_pages:
            path = '/index.html'
        return super().translate_path(path)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    # ---------- ortak yardımcılar ----------
    def log_message(self, fmt, *args):
        # Sorag setirindäki token/kod loga düşmez (`?token=...` arassalanýar)
        applog.info('http', ip=self._client_ip(), msg=applog.redact(fmt % args)[:300])

    def _client_ip(self):
        """Müşderiniň IP-si. Yzky proksi (nginx) ynamly bolsa X-Forwarded-For okalýar.

        Başga halda başlyk diňe öz IP-mizi aýdýar (spoof edip çäklendirijini
        aýlanyp geçip bolmaz).
        """
        if cfg.TRUST_PROXY:
            xff = self.headers.get('X-Forwarded-For') or ''
            if xff:
                last = xff.split(',')[-1].strip()
                if last:
                    return last[:64]
        try:
            return self.client_address[0] if self.client_address else ''
        except Exception:
            return ''

    def address_string(self):
        return self._client_ip()

    def _send_json(self, status, obj, clear_media_cookie=False):
        self._api_status = int(status)
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        token = (obj.get('token') if isinstance(obj, dict) else '') or self._token()
        if clear_media_cookie:
            self.send_header(
                'Set-Cookie',
                'bilim_media_token=; Path=/uploads/; Max-Age=0; HttpOnly; SameSite=Lax',
            )
        elif token and int(status) < 400:
            cookie = (
                'bilim_media_token=%s; Path=/uploads/; Max-Age=%d; HttpOnly; SameSite=Lax'
                % (token, max(1, cfg.SESSION_TTL_MS // 1000))
            )
            proto = (self.headers.get('X-Forwarded-Proto') or '').split(',')[0].strip().lower()
            if cfg.IS_PRODUCTION or proto == 'https':
                cookie += '; Secure'
            self.send_header('Set-Cookie', cookie)
        self.end_headers()
        try:
            self.wfile.write(body)
        except Exception:
            pass

    def _read_json(self):
        """JSON göwdüni howpsuz okap, DICT gaýtarýar."""
        # Reject ambiguous framing instead of silently treating malformed
        # Content-Length as an empty request body (request-smuggling defense).
        if self.headers.get('Transfer-Encoding'):
            raise ValueError('Transfer-Encoding desteklenmeýär')
        lengths = self.headers.get_all('Content-Length') or []
        if len(lengths) > 1:
            raise ValueError('Content-Length gaýtalandy')
        if not lengths:
            return {}
        raw_length = str(lengths[0]).strip()
        if not raw_length or not raw_length.isdigit():
            raise ValueError('Content-Length nädogry')
        length = int(raw_length)
        if length > cfg.MAX_BODY_BYTES:
            raise PayloadTooLarge('göwde örän uly')
        if length == 0:
            return {}
        content_type = (self.headers.get('Content-Type') or '').split(';', 1)[0].strip().lower()
        if content_type != 'application/json' and not (
                content_type.startswith('application/') and content_type.endswith('+json')):
            raise ValueError('Content-Type application/json bolmaly')
        raw = self.rfile.read(length)
        if len(raw) != length:
            raise ValueError('göwde doly iberilmedi')
        try:
            data = json.loads(raw.decode('utf-8'))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ValueError('invalid json')
        if not isinstance(data, dict):
            raise ValueError('obýekt gerek')
        return data

    def _token(self):
        auth = self.headers.get('Authorization') or ''
        if auth.lower().startswith('bearer '):
            return auth[7:].strip()
        return ''

    def _user(self):
        return user_for_token(self._token())

    def _require_user(self):
        user = self._user()
        if not user:
            self._send_json(401, {'error': 'giriş talap edilýär'})
        return user

    def _media_cookie_token(self):
        """Read the HttpOnly, path-scoped cookie used only for uploaded media."""
        for part in (self.headers.get('Cookie') or '').split(';'):
            key, sep, value = part.strip().partition('=')
            if sep and key == 'bilim_media_token':
                return value.strip()
        return ''

    def _serve_upload(self, fname, head_only=False):
        """Serve a stored upload only to its owner or an authenticated content viewer."""
        if not re.fullmatch(r'[0-9a-f]{20}\.[a-z0-9]{1,8}', str(fname or '')):
            return self.send_error(404, 'Not Found')
        token = self._media_cookie_token()
        user = user_for_token(token) if token else None
        if not user:
            return self.send_error(401, 'Authentication Required')

        with db() as conn:
            row = conn.execute(
                'SELECT user_id, name, mime, size FROM uploads WHERE fname = ?',
                (fname,),
            ).fetchone()
            if not row:
                return self.send_error(404, 'Not Found')
            allowed = (
                int(row['user_id']) == int(user['id'])
                or user.get('role') in ('owner', 'admin')
            )
            if not allowed:
                marker = 'uploads/' + fname
                references = conn.execute(
                    'SELECT id, kind, key, owner_id FROM content WHERE instr(data, ?) > 0',
                    (marker,),
                ).fetchall()
                for content_ref in references:
                    if content_ref['kind'] != 'exam':
                        allowed = True
                        break
                    if user.get('role') in ('owner', 'admin'):
                        allowed = True
                        break
                    if user.get('role') == 'student':
                        allowed = bool(conn.execute(
                            "SELECT 1 FROM exam_attempts WHERE user_id = ? AND exam_key IN (?, ?) "
                            "AND status IN ('open', 'done') LIMIT 1",
                            (user['id'], str(content_ref['key'] or ''), str(content_ref['id'])),
                        ).fetchone())
                    else:
                        shared = content_shared_with(conn, content_ref['id'], user['id'])
                        allowed = (
                            (content_ref['owner_id'] is not None
                             and int(content_ref['owner_id']) == int(user['id']))
                            or bool(shared)
                        )
                    if allowed:
                        break
            if not allowed:
                return self.send_error(404, 'Not Found')

        path = os.path.realpath(os.path.join(UPLOAD_DIR, fname))
        root = os.path.realpath(UPLOAD_DIR)
        if os.path.commonpath((root, path)) != root or not os.path.isfile(path):
            return self.send_error(404, 'Not Found')
        size = os.path.getsize(path)
        start, end, status = 0, size - 1, 200
        range_header = self.headers.get('Range')
        if range_header:
            match = RANGE_RE.fullmatch(range_header.strip())
            if not match or size <= 0 or not (match.group(1) or match.group(2)):
                self.send_response(416)
                self.send_header('Content-Range', 'bytes */%d' % size)
                self.send_header('Content-Length', '0')
                self.end_headers()
                return
            first, last = match.groups()
            if not first:
                suffix = int(last)
                if suffix <= 0:
                    self.send_response(416)
                    self.send_header('Content-Range', 'bytes */%d' % size)
                    self.send_header('Content-Length', '0')
                    self.end_headers()
                    return
                start, end = max(0, size - suffix), size - 1
            else:
                start = int(first)
                end = int(last) if last else size - 1
            if start >= size or start > end:
                self.send_response(416)
                self.send_header('Content-Range', 'bytes */%d' % size)
                self.send_header('Content-Length', '0')
                self.end_headers()
                return
            end = min(end, size - 1)
            status = 206

        length = max(0, end - start + 1)
        self.send_response(status)
        self.send_header('Content-Type', str(row['mime'] or self.guess_type(path)))
        self.send_header('Content-Length', str(length))
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Cache-Control', 'private, no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        if status == 206:
            self.send_header('Content-Range', 'bytes %d-%d/%d' % (start, end, size))
        self.end_headers()
        if head_only or length <= 0:
            return
        try:
            with open(path, 'rb') as fh:
                fh.seek(start)
                remaining = length
                while remaining:
                    chunk = fh.read(min(65536, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            return

    # ---------- statik dosyalar (Range destekli) ----------
    def send_head(self):
        self._range_len = None
        path = self.translate_path(self.path)
        # Kodyň, maglumat bazasynyň, açarlaryň (.local.json) we `.git`-iň üstünden okalmazlygy
        rel = os.path.relpath(path, ROOT).replace(os.sep, '/')
        if rel.startswith('..'):
            rel = ''
        if not self._static_allowed(rel):
            self.send_error(404, 'Not Found')
            return None
        header = self.headers.get('Range')
        if not header or os.path.isdir(path) or not os.path.exists(path):
            return super().send_head()
        match = RANGE_RE.match(header.strip())
        if not match:
            return super().send_head()
        size = os.path.getsize(path)
        start = int(match.group(1)) if match.group(1) else 0
        end = int(match.group(2)) if match.group(2) else size - 1
        if start >= size or start > end:
            self.send_error(416, 'Requested Range Not Satisfiable')
            return None
        end = min(end, size - 1)
        length = end - start + 1
        handle = open(path, 'rb')
        handle.seek(start)
        self._range_len = length
        self.send_response(206)
        self.send_header('Content-Type', self.guess_type(path))
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Range', 'bytes %d-%d/%d' % (start, end, size))
        self.send_header('Content-Length', str(length))
        self.end_headers()
        return handle

    def copyfile(self, source, outputfile):
        remaining = getattr(self, '_range_len', None)
        if remaining is None:
            return super().copyfile(source, outputfile)
        while remaining > 0:
            chunk = source.read(min(65536, remaining))
            if not chunk:
                break
            outputfile.write(chunk)
            remaining -= len(chunk)

    def end_headers(self):
        if self.headers.get('Range') is None:
            self.send_header('Accept-Ranges', 'bytes')
        # HTML/CSS/JS: brauzer hemişe täzeden barlar (täzelikden soň köne faýl galmaz)
        path = urlparse(self.path).path
        if path.endswith('/'):
            path += 'index.html'
        ext = os.path.splitext(path)[1].lower()
        if not path.startswith('/api/') and ext in ('.html', '.js', '.css', '.webmanifest') \
                and self.headers.get('Upgrade') is None:
            self.send_header('Cache-Control', 'no-cache')
        # Howpsuzlyk başlyklary (ähli jogap üçin; WebSocket el sıkışmasynda goşulmaýar)
        if self.headers.get('Upgrade') is None:
            try:
                self.send_header('X-Content-Type-Options', 'nosniff')
                self.send_header('X-Frame-Options', 'SAMEORIGIN')
                self.send_header('Referrer-Policy', 'same-origin')
                self.send_header('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=(self)')
                self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
                if self.headers.get('Range') is None:
                    self.send_header('Content-Security-Policy', self.CSP)
                # HTTPS arkasynda (proksi ýa-da göni TLS): HSTS
                if cfg.IS_PRODUCTION or cfg.TRUST_PROXY:
                    proto = (self.headers.get('X-Forwarded-Proto') or '').split(',')[0].strip().lower()
                    if proto == 'https':
                        self.send_header('Strict-Transport-Security',
                                         'max-age=31536000; includeSubDomains')
            except Exception:
                pass
        super().end_headers()

    # ---------- yönlendirme ----------
    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/uploads/'):
            return self._serve_upload(parsed.path[len('/uploads/'):])
        if parsed.path == '/ws':
            return self.ws_handshake(parsed)
        if parsed.path.startswith('/api/'):
            return self.api('GET', parsed)
        return super().do_GET()

    def do_HEAD(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/uploads/'):
            return self._serve_upload(parsed.path[len('/uploads/'):], head_only=True)
        return super().do_HEAD()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/'):
            return self.api('POST', parsed)
        self._send_json(404, {'error': 'not found'})

    def do_PUT(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/'):
            return self.api('PUT', parsed)
        self._send_json(404, {'error': 'not found'})

    def do_PATCH(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/'):
            return self.api('PATCH', parsed)
        self._send_json(404, {'error': 'not found'})

    def do_DELETE(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/'):
            return self.api('DELETE', parsed)
        self._send_json(404, {'error': 'not found'})

    # ---------- REST API ----------
    def api(self, method, parsed):
        path = parsed.path
        self._api_status = 0
        t0 = time.time()
        try:
            if path == '/api/health' and method == 'GET':
                # Saglyk barlagy: içerki sazlamalar (AI açar bar/ýok, model, e-poçta
                # ýagdaýy, mazmun sanawy) buýda görkezilmeýär — diňe hyzmatyň işleýändigi.
                # Otag atlary `/api/rooms`-da eýýäm açyk, şonuň üçin zyýany ýok.
                return self._send_json(200, {'ok': True, 'time': now_ms(), 'version': APP_VERSION,
                                             'rooms': list(content_rooms().keys())})

            if path == '/api/ai' and method == 'POST':
                return self.api_ai()

            if path == '/api/upload' and method == 'POST':
                return self.api_upload()

            if path == '/api/auth' and method == 'POST':
                return self.api_auth()

            if path == '/api/auth/verify' and method == 'POST':
                return self.api_auth_verify()

            if path == '/api/auth/code' and method == 'POST':
                return self.api_auth_code()

            if path == '/api/logout' and method == 'POST':
                token = self._token()
                who = user_for_token(token) if token else None
                if token:
                    with db() as conn:
                        conn.execute('DELETE FROM sessions WHERE token = ?', (token,))
                        conn.commit()
                    if who:
                        # Ulanylmadyk WS biletleri hem ýatyrylýar
                        with db() as conn:
                            ws_tickets.revoke_for_user(conn, who['id'])
                log_activity(who, 'auth.logout', 'user', (who or {}).get('email', ''),
                             {}, self._client_ip())
                return self._send_json(200, {'ok': True}, clear_media_cookie=True)

            if path == '/api/progress/start' and method == 'POST':
                return self.api_progress_start()
            if path == '/api/progress/complete' and method == 'POST':
                return self.api_progress_complete()
            if path == '/api/ws/ticket' and method == 'POST':
                return self.api_ws_ticket()

            if path == '/api/me' and method == 'GET':
                user = self._require_user()
                if not user:
                    return
                return self._send_json(200, {'user': row_user(user), 'data': load_progress(user['id'])})

            if path == '/api/data':
                user = self._require_user()
                if not user:
                    return
                if method == 'GET':
                    return self._send_json(200, load_progress(user['id']))
                if method == 'PUT':
                    payload = self._read_json()
                    if not isinstance(payload, dict):
                        return self._send_json(400, {'error': 'obýekt gerek'})
                    merged = default_progress()
                    merged.update(payload)
                    # `enroll` haty iberilmedik bolsa — ýazylmalara degilmeýär (öňki ýaly galýar)
                    if 'enroll' not in payload:
                        merged['enroll'] = None
                    res = save_progress(user, merged, rev=payload.get('rev'))
                    if isinstance(res, dict) and res.get('conflict'):
                        # Başga enjamda täzelendi — 409 + server nusgasy
                        data = load_progress(user['id'])
                        return self._send_json(409, {'error': 'Başga enjamda täzelendi',
                                                     'conflict': True, 'data': data})
                    log_activity(user, 'data.save', 'progress', user['id'],
                                 {'xp': (res or {}).get('xp', 0),
                                  'courses': len(merged.get('courses') or {}),
                                  'videos': len(merged.get('video') or {})},
                                 self._client_ip())
                    return self._send_json(200, {'ok': True, 'xp': (res or {}).get('xp', 0),
                                                 'rev': (res or {}).get('rev', 1)})

            if path == '/api/courses/teachers' and method == 'GET':
                return self.api_course_teachers()
            if path == '/api/courses':
                if method == 'GET':
                    return self.api_courses()
                if method == 'POST':
                    return self.api_course_create()
            match = re.match(r'^/api/courses/([A-Za-z0-9_-]+)$', path)
            if match and method == 'DELETE':
                return self.api_course_delete(match.group(1))

            if path == '/api/events':
                if method == 'GET':
                    return self.api_events()
                if method == 'POST':
                    return self.api_event_create()
            match = re.match(r'^/api/events/([A-Za-z0-9_-]+)$', path)
            if match and method == 'DELETE':
                return self.api_event_delete(match.group(1))

            if path == '/api/rooms' and method == 'GET':
                return self.api_rooms()
            if path == '/api/rooms/messages' and method == 'GET':
                return self.api_room_messages(parsed)
            if path == '/api/rooms/join' and method == 'POST':
                return self.api_room_member(True)
            if path == '/api/rooms/leave' and method == 'POST':
                return self.api_room_member(False)

            if path == '/api/attendance':
                if method == 'GET':
                    return self.api_attendance()
                if method == 'POST':
                    return self.api_attendance_add()
            match = re.match(r'^/api/attendance/(\d+)$', path)
            if match and method == 'DELETE':
                return self.api_attendance_delete(int(match.group(1)))

            if path == '/api/attendance/active' and method == 'GET':
                return self.api_att_active()
            if path == '/api/attendance/checkin' and method == 'POST':
                return self.api_att_checkin()
            if path == '/api/attendance/sessions':
                if method == 'GET':
                    return self.api_att_sessions(parsed)
                if method == 'POST':
                    return self.api_att_session_create()
            match = re.match(r'^/api/attendance/sessions/(\d+)$', path)
            if match and method in ('PATCH', 'PUT'):
                return self.api_att_session_update(int(match.group(1)))
            match = re.match(r'^/api/attendance/sessions/(\d+)/mark$', path)
            if match and method == 'POST':
                return self.api_att_session_mark(int(match.group(1)))

            if path == '/api/perms' and method == 'GET':
                return self.api_perms()

            if path == '/api/users/summary' and method == 'GET':
                return self.api_users_summary()

            if path == '/api/diag' and method == 'POST':
                return self.api_diag()

            if path == '/api/enroll/code' and method == 'POST':
                return self.api_enroll_code()

            if path == '/api/auth/access' and method == 'POST':
                return self.api_auth_access()

            if path == '/api/admin/users' and method == 'GET':
                return self.api_admin_users(parsed)

            if path == '/api/admin/role' and method == 'POST':
                return self.api_admin_role()

            if path == '/api/admin/user/perms' and method == 'POST':
                return self.api_admin_user_perms()

            if path == '/api/admin/logs' and method == 'GET':
                return self.api_admin_logs(parsed)

            if path == '/api/content' and method == 'GET':
                return self.api_content()

            # ---------- Synaglar (serwer taraply) ----------
            match = re.match(r'^/api/exams/attempt/(\d+)/answer$', path)
            if match and method == 'POST':
                return self.api_exam_answer(int(match.group(1)))
            match = re.match(r'^/api/exams/attempt/(\d+)/finish$', path)
            if match and method == 'POST':
                return self.api_exam_finish(int(match.group(1)))
            match = re.match(r'^/api/exams/([A-Za-z0-9_-]+)/start$', path)
            if match and method == 'POST':
                return self.api_exam_start()

            if path == '/api/xp/history' and method == 'GET':
                return self.api_xp_history()
            if path == '/api/ranking' and method == 'GET':
                return self.api_ranking()
            if path == '/api/admin/xp' and method == 'GET':
                return self.api_admin_xp(parsed)

            if path == '/api/admin/content' and method == 'POST':
                return self.api_admin_content_create()
            match = re.match(r'^/api/admin/content/(\d+)$', path)
            if match and method in ('PUT', 'DELETE'):
                return self.api_admin_content_item(int(match.group(1)), method)
            match = re.match(r'^/api/admin/content/(\d+)/share(?:/(\d+))?$', path)
            if match and method in ('GET', 'POST', 'DELETE'):
                return self.api_admin_content_share(
                    int(match.group(1)), int(match.group(2)) if match.group(2) else None, method)

            if path == '/api/admin/attendance' and method == 'GET':
                return self.api_admin_attendance(parsed)

            if path == '/api/admin/enrollments' and method == 'GET':
                return self.api_admin_enrollments()
            match = re.match(r'^/api/admin/enrollments/(\d+)$', path)
            if match and method == 'DELETE':
                return self.api_admin_enrollment_delete(int(match.group(1)))

            if path == '/api/admin/codes':
                if method == 'GET':
                    return self.api_admin_codes()
                if method == 'POST':
                    return self.api_admin_code_create()
            match = re.match(r'^/api/admin/codes/(\d+)$', path)
            if match and method == 'DELETE':
                return self.api_admin_code_revoke(int(match.group(1)))

            if path == '/api/profile' and method == 'POST':
                return self.api_profile()

            return self._send_json(404, {'error': 'not found'})
        except PayloadTooLarge as exc:
            return self._send_json(413, {'error': str(exc) or 'göwde örän uly'})
        except ValueError as exc:
            return self._send_json(400, {'error': str(exc)})
        except Exception as exc:  # noqa: BLE001
            # Içerki maglumatlar (traceback, ýollar) müşderä iberilmeýär — diňe loga ýazylýar
            applog.error('api.exception', method=method, path=applog.clean_path(path),
                         status=500, ms=int((time.time() - t0) * 1000),
                         error_type=type(exc).__name__, error=applog.redact(repr(exc))[:300],
                         ip=self._client_ip())
            return self._send_json(500, {'error': 'Serwerde säwlik boldy'})
        finally:
            if self._api_status:
                ms = int((time.time() - t0) * 1000)
                applog.info('api', method=method, path=applog.clean_path(path),
                            status=self._api_status, ms=ms, ip=self._client_ip())
                if ms > 1500:
                    applog.warn('api.slow', method=method, path=applog.clean_path(path), ms=ms)

    # ---------- Faýl ýükleme (surat, wideo, ses, resminama) ----------
# Başlatma
# ----------------------------------------------------------------------
def _server_class(host):
    """HOST IPv6 adresi ise ('::', '::1', …) AF_INET6 ile dinle; '::' iki aileyi de kabul eder."""
    class _Server(ThreadingHTTPServer):
        address_family = socket.AF_INET6 if ':' in host else socket.AF_INET
        allow_reuse_address = True

        def server_bind(self):
            if self.address_family == socket.AF_INET6 and host in ('::', ''):
                try:
                    self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
                except OSError:
                    pass
            super().server_bind()
    return _Server


def check_config():
    """Önümçilik režiminde hökmany sazlamalaryň barlagy.

    Ýetmezçilik bar bolsa önümçilikde serwer BAŞLAMAÝAR (ýalňyşlyk bilen
    işläp duran howpsuz däl tertibe düşmez). Işläp döredilişde bolsa diňe
    duýduryş berilýär.
    """
    problems = cfg.production_problems(MAIL_ENABLED, OWNER_EMAILS)
    if problems and cfg.IS_PRODUCTION:
        for p in problems:
            sys.stderr.write('[BILIM] ERROR: %s\n' % p)
        raise SystemExit('Önümçilik režiminde konfigurasiýa doly däl (BILIM_ENV=production). '
                         'Serwer başlamaýar — sazlamalary düzediň ýa-da BILIM_ENV=development goýuň.')
    for p in problems:
        applog.warn('config.warning', msg=p)


def start_background_jobs(stop_event):
    """Arka fondaky işler: köne rate-limit/sessiýa hatlaryny arassalamak, WS ýürek urgusy."""
    def _cleanup_loop():
        while not stop_event.wait(300):
            try:
                with db() as conn:
                    RateLimiter.cleanup(conn, max(AUTH_RL_WINDOW, 15 * 60 * 1000))
                    session_store.purge_expired(conn)
                    ws_tickets.purge(conn)
                    conn.execute('DELETE FROM progress_sessions WHERE expires < ?', (now_ms(),))
                    conn.commit()
            except Exception as exc:  # noqa: BLE001
                applog.warn('jobs.cleanup_error', error=applog.redact(repr(exc))[:200])

    threading.Thread(target=_cleanup_loop, name='bilim-cleanup', daemon=True).start()
    threading.Thread(target=ws_heartbeat_loop, args=(stop_event,), name='bilim-ws-heartbeat', daemon=True).start()


def main():
    check_config()
    init_db()
    stop_event = threading.Event()
    start_background_jobs(stop_event)
    server = _server_class(HOST)((HOST, PORT), Handler)
    server.daemon_threads = True
    applog.info('server.start', host=HOST, port=PORT, env=cfg.ENVIRONMENT, trust_proxy=cfg.TRUST_PROXY,
                db=os.path.basename(DB_PATH), version=APP_VERSION,
                mail=bool(MAIL_ENABLED), ai=bool(AI_KEY))
    print('BILIM serweri yayında → http://localhost:%d' % PORT)
    print('API: /api/health · WebSocket: /ws · DB: %s' % DB_PATH)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nSerwer durduruldy.')
    finally:
        stop_event.set()
        server.server_close()


if __name__ == '__main__':
    main()
