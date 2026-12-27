"""Parol hash-lary — PBKDF2-HMAC-SHA256, wersiýaly format.

Saklanýan format (users.hash):
    pbkdf2_sha256$<iterasiýa>$<hex-digest>        (täze)
Köne hatlar:
    <hex-digest>                                   (120000 iterasiýa, 2026-njy ýyla çenli)

Duz (`salt`) aýratyn sütünde (users.salt) galýar — şeýlelikde albom
çalyşmagy (format) bozmazdan köne hatlary hem barlap bolýar.
Şowly girişden soň `needs_rehash()` True bolsa hash täzelenýär.
"""
import hashlib
import hmac
import re
import secrets

SCHEME = 'pbkdf2_sha256'
DEFAULT_ITERATIONS = 260000       # BILIM_PBKDF2_ITERATIONS arkaly üýtgedilip bilner
LEGACY_ITERATIONS = 120000        # köne hatlaryň iterasiýa sany
MAX_ITERATIONS = 5000000

_STORED_RE = re.compile(r'^pbkdf2_sha256\$(\d{5,8})\$([0-9a-f]{32,128})$')
_LEGACY_RE = re.compile(r'^[0-9a-f]{32,128}$')


def hash_password(password, salt=None, iterations=None):
    """(salt, saklanýan-hash) gaýtarýar."""
    salt = salt or secrets.token_hex(16)
    it = int(iterations or DEFAULT_ITERATIONS)
    if it < 1 or it > MAX_ITERATIONS:
        it = DEFAULT_ITERATIONS
    digest = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt.encode('utf-8'), it)
    return salt, '%s$%d$%s' % (SCHEME, it, digest.hex())


def _parse(stored):
    """Saklanýan hash → (iterasiýa, hex-digest) ýa-da None."""
    stored = str(stored or '')
    m = _STORED_RE.match(stored)
    if m:
        return int(m.group(1)), m.group(2)
    if _LEGACY_RE.match(stored):
        return LEGACY_ITERATIONS, stored
    return None


def verify_password(password, salt, stored, iterations=None):
    """Paroly hakyky wagtda deňeşdirýär (constant-time)."""
    parsed = _parse(stored)
    if not parsed or not salt:
        return False
    it, expected = parsed
    try:
        digest = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), str(salt).encode('utf-8'), it)
    except (TypeError, ValueError, OverflowError):
        return False
    return hmac.compare_digest(digest.hex(), expected)


def needs_rehash(stored, iterations=None):
    """Şowly girişden soň hashy täzelemeli mi?"""
    parsed = _parse(stored)
    if not parsed:
        return True
    want = int(iterations or DEFAULT_ITERATIONS)
    it, _ = parsed
    return it < want


def password_problem(password, min_len=8):
    """Täze hasap üçin parol syýasaty. Näsazlyk bar bolsa tekst, ýogsam ''."""
    pw = str(password or '')
    if len(pw) < int(min_len):
        return 'Parol azyndan %d nyşan bolmaly' % int(min_len)
    if len(pw) > 128:
        return 'Parol gaty uzyn (iň köp 128 nyşan)'
    if pw.strip() != pw:
        return 'Parolyň başynda/soňunda boşluk bolmaly däl'
    if pw.lower() in ('12345678', 'password', 'parol123', 'qwerty123', 'bilim123', '11111111'):
        return 'Parol gaty ýönekeý — başga parol saýlaň'
    return ''
