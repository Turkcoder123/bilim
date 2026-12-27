"""Access code-lar: plainttext saklanmaýar — diňe HMAC-SHA256 digest.

- Format: `BILIM-XXXX-XXXX` (31 nyşanly elipbiý; 2 × 4 nyşan ≈ 40 bit).
- Saklanýan baha: `access_codes.code_hash = HMAC-SHA256(pepper, canonical_code)`.
- Pepper: `BILIM_CODE_PEPPER` daşky gurşaw üýngeýäninden ýa-da `codes.local.json`
  faýlyndan (git-e girmeýär, awtomatik döredilýär). Pepper ýitse ähli kodlar
  işlemez → ätiýaçlyk nusgada saklalyň!
- Plaintext kod diňe döredilende bir gezek gaýtarylýar.
"""
import hashlib
import hmac
import json
import os
import re
import secrets
import time

from app import config as cfg

ACCESS_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
ACCESS_TTL_MAX_MIN = 60
ACCESS_USES_MAX = 5000

_pepper_cache = None


def now_ms():
    return int(time.time() * 1000)


def pepper():
    """Kod digest-leri üçin gizlin açar (bir gezek okalýar)."""
    global _pepper_cache
    if _pepper_cache:
        return _pepper_cache
    val = os.environ.get('BILIM_CODE_PEPPER', '').strip()
    path = os.path.join(cfg.ROOT, 'codes.local.json')
    if not val:
        try:
            with open(path, 'r', encoding='utf-8') as fh:
                data = json.load(fh)
            if isinstance(data, dict) and data.get('pepper'):
                val = str(data['pepper'])
        except Exception:
            pass
    if not val:
        val = secrets.token_hex(32)
        try:
            with open(path, 'w', encoding='utf-8') as fh:
                json.dump({'pepper': val}, fh)
            try:
                os.chmod(path, 0o600)
            except OSError:
                pass
        except Exception:
            pass
    _pepper_cache = val
    return val


def normalize_access_code(raw):
    """'bilim abcd 1234' → 'BILIM-ABCD-1234' (nädogry bolsa '')."""
    s = re.sub(r'[^A-Za-z0-9]', '', str(raw or '')).upper()
    if not s.startswith('BILIM') or len(s) != 13:
        return ''
    body = s[5:]
    return 'BILIM-%s-%s' % (body[:4], body[4:])


def code_digest(code):
    """Kanonik kod üçin deterministik digest (HMAC-SHA256)."""
    norm = normalize_access_code(code) or str(code or '')
    return hmac.new(pepper().encode('utf-8'), norm.encode('utf-8'), hashlib.sha256).hexdigest()


def find_access_code(conn, raw):
    """(row, error) — işjeň, möhleti gutarmadyk, ulanyş haky bar kod.

    Köne (plaintext) hatlar duş gelende awtomatik hashlanyp täzelenýär.
    """
    code = normalize_access_code(raw)
    if not code:
        return None, 'Access code nädogry formatda'
    digest = code_digest(code)
    row = conn.execute('SELECT * FROM access_codes WHERE code_hash = ? ORDER BY id DESC LIMIT 1',
                       (digest,)).fetchone()
    if not row:
        # Gabatlyk üçin: hashlanmadyk köne hatlar (migrasiýa entek işlemändir)
        row = conn.execute("SELECT * FROM access_codes WHERE (code_hash IS NULL OR code_hash = '') "
                           "AND code = ? ORDER BY id DESC LIMIT 1", (code,)).fetchone()
        if row:
            conn.execute("UPDATE access_codes SET code_hash = ?, code = ? WHERE id = ?",
                         (digest, 'h:' + digest, row['id']))
            conn.commit()
            row = conn.execute('SELECT * FROM access_codes WHERE id = ?', (row['id'],)).fetchone()
    if not row:
        return None, 'Access code tapylmady'
    if int(row['revoked']):
        return None, 'Access code işjeň däl'
    if int(row['uses_left']) <= 0:
        return None, 'Access code-yň ulanyş haky gutardy'
    if int(row['expires']) < now_ms():
        return None, 'Access code-yň möhleti gutardy'
    return row, None


def consume_access_code(conn, code_hash):
    """Kodyň bir ulanyşyny atomik usulda sarp edýär (bäsdeşlik howpsuz)."""
    cur = conn.execute(
        'UPDATE access_codes SET uses_left = uses_left - 1 '
        'WHERE code_hash = ? AND uses_left > 0', (str(code_hash or ''),))
    conn.commit()
    return cur.rowcount > 0


def new_access_code(conn, role, minutes, uses, created_by, note='', purpose='invite',
                    course_id=None, meta=None):
    """Täze access code döredýär. (row, plain_code, error) gaýtarýar."""
    if role not in ('admin', 'teacher', 'student'):
        return None, None, 'nädogry rol'
    try:
        minutes = int(minutes)
    except (TypeError, ValueError):
        minutes = ACCESS_TTL_MAX_MIN
    if minutes < 1 or minutes > ACCESS_TTL_MAX_MIN:
        return None, None, 'Möhlet 1–%d minut bolmaly' % ACCESS_TTL_MAX_MIN
    try:
        uses = int(uses)
    except (TypeError, ValueError):
        uses = 1
    if uses < 1 or uses > ACCESS_USES_MAX:
        return None, None, 'Ulanyş sany 1–%d bolmaly' % ACCESS_USES_MAX
    now = now_ms()
    for _ in range(50):
        left = ''.join(secrets.choice(ACCESS_ALPHABET) for _ in range(4))
        right = ''.join(secrets.choice(ACCESS_ALPHABET) for _ in range(4))
        code = 'BILIM-%s-%s' % (left, right)
        digest = code_digest(code)
        if conn.execute('SELECT 1 FROM access_codes WHERE code_hash = ?', (digest,)).fetchone():
            continue
        # `code` sütüni köne shema üçin NOT NULL + UNIQUE; plaintext saklaman, şol bir
        # digest-iň gysga nusgasyny ýazýarys (`h:`-bilen) — bu hiç haçan dogry kod bolup bilmez.
        cur = conn.execute(
            'INSERT INTO access_codes(code, code_hash, role, purpose, uses_total, uses_left, expires, '
            'created_by, created_by_name, created, note, course_id, meta) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            ('h:' + digest, digest, role, purpose, uses, uses, now + minutes * 60000, created_by['id'],
             created_by.get('name') or '', now, str(note or '')[:120], course_id,
             json.dumps(meta or {}, ensure_ascii=False)))
        conn.commit()
        return (conn.execute('SELECT * FROM access_codes WHERE id = ?', (cur.lastrowid,)).fetchone(),
                code, None)
    return None, None, 'Kod generasiýasy başartmady'


def row_access_code(row, plain=None, perms=None):
    """Kodyň UI görnüşi.

    `plain` diňe döredilen pursatda berilýär; başga ýagdaýda `code` boş we
    `masked=True` gaýtarylýar (hash hiç haçan müşderä görkezilmeýär).
    """
    now = now_ms()
    left = int(row['uses_left'])
    exp = int(row['expires'])
    if int(row['revoked']):
        status = 'revoked'
    elif left <= 0:
        status = 'used'
    elif exp < now:
        status = 'expired'
    else:
        status = 'active'
    try:
        meta = json.loads(row['meta'] or '{}')
        if not isinstance(meta, dict):
            meta = {}
    except Exception:
        meta = {}
    return {
        'id': row['id'], 'code': str(plain or ''), 'masked': not plain,
        'role': row['role'], 'purpose': row['purpose'],
        'usesTotal': int(row['uses_total']), 'usesLeft': left, 'expires': exp,
        'minutesLeft': max(0, int((exp - now) / 60000)),
        'createdBy': row['created_by'], 'createdByName': row['created_by_name'] or '',
        'created': row['created'], 'revoked': bool(row['revoked']), 'note': row['note'] or '',
        'status': status,
        'courseId': row['course_id'] or '',
        'meta': meta,
        'permGrant': meta.get('perms') or [], 'permDeny': meta.get('deny') or [],
        'shared': meta.get('shared') or [],
        'perms': list(perms or []),
    }

