"""BILIM — daşky gurşaw konfigurasiýasy (bir ýerde).

Ähli sazlamalar daşky gurşaw üýtgeýänlerinden okalýar; `.local.json`
faýllary (ai/mail/owner) server.py-de galýar, sebäbi olar `.gitignore`-da.
"""
import os


def _env(name, default=''):
    val = os.environ.get(name)
    return default if val is None else val


def _bool(name, default=False):
    raw = os.environ.get(name)
    if raw is None or not str(raw).strip():
        return default
    return str(raw).strip().lower() in ('1', 'true', 'yes', 'on')


def _int(name, default, lo=None, hi=None):
    try:
        val = int(str(os.environ.get(name, '')).strip() or default)
    except (TypeError, ValueError):
        val = int(default)
    if lo is not None:
        val = max(lo, val)
    if hi is not None:
        val = min(hi, val)
    return val


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 'development' | 'production'  (BILIM_ENV)
ENVIRONMENT = _env('BILIM_ENV', 'development').strip().lower() or 'development'
IS_PRODUCTION = ENVIRONMENT in ('production', 'prod')

# Maglumat bazasy: synaglarda BILIM_DB arkaly wagtlaýyn faýl berilýär.
DB_PATH = _env('BILIM_DB', '').strip() or os.path.join(ROOT, 'bilim.db')
HOST = _env('BILIM_HOST', '0.0.0.0')
PORT = _int('BILIM_PORT', 1234, 1, 65535)

# Yzky proksi (nginx) arkasynda işleýän bolsa: X-Forwarded-For ynamly.
TRUST_PROXY = _bool('BILIM_TRUST_PROXY', False)

SESSION_TTL_MS = _int('BILIM_SESSION_DAYS', 30, 1, 365) * 86400000
# Rol üýtgände ulanyjynyň ähli sessiýalaryny ýatyrmak (deslapky: ýok — hukuklar
# her soragda DB-den täzeden okalýar; isleseňiz 1 edip güýçlendirip bilersiňiz).
REVOKE_SESSIONS_ON_ROLE = _bool('BILIM_REVOKE_SESSIONS_ON_ROLE', False)
PBKDF2_ITERATIONS = _int('BILIM_PBKDF2_ITERATIONS', 260000, 120000, 2000000)
PASSWORD_MIN_LEN = _int('BILIM_PASSWORD_MIN_LEN', 8, 8, 64)

# SMTP bolmasa (öňki özboluşly ýerel tertip) -> diňe açyk rugsat bilen.
ALLOW_DIRECT_AUTH = _bool('BILIM_ALLOW_DIRECT_AUTH', False)

# Faýl ýazýan ýerler (synaglarda wagtlaýyn bukja berilýär)
UPLOAD_DIR = _env('BILIM_UPLOAD_DIR', '').strip() or os.path.join(ROOT, 'uploads')
DIAG_LOG = _env('BILIM_DIAG_LOG', '').strip() or os.path.join(ROOT, 'diag.log')

# XP (server taraply hasaplanýar) — wagt derwezeleri (sekunt)
XP_MODULE_MIN_SEC = _int('BILIM_XP_MODULE_MIN_SEC', 0, 0, 3600)
XP_VIDEO_MIN_SEC = _int('BILIM_XP_VIDEO_MIN_SEC', 3, 0, 3600)
XP_GAME_MIN_SEC = _int('BILIM_XP_GAME_MIN_SEC', 10, 0, 3600)

# WebSocket: bir gezeklik bilet (ticket)
WS_TICKET_TTL_SEC = _int('BILIM_WS_TICKET_TTL_SEC', 30, 5, 300)
# Köne usul: token-y WS URL-inde kabul etmek (diňe gabatlyk üçin; 0 = diňe bilet)
# URL query token auth leaks credentials through logs/history; use one-time tickets.
WS_ALLOW_TOKEN = _bool('BILIM_WS_ALLOW_TOKEN', False)

# Çäkler
MAX_BODY_BYTES = _int('BILIM_MAX_BODY_KB', 8000, 64, 65536) * 1024
PROGRESS_MAX_BYTES = _int('BILIM_PROGRESS_MAX_KB', 400, 4, 4096) * 1024
UPLOAD_QUOTA_BYTES = _int('BILIM_UPLOAD_QUOTA_MB', 50, 1, 20000) * 1048576
UPLOAD_MAX_FILES = _int('BILIM_UPLOAD_MAX_FILES', 400, 1, 100000)
CONTENT_MAX_BYTES = _int('BILIM_CONTENT_MAX_KB', 200, 4, 4096) * 1024

# Rate limit (SQLite esasyly)
RL_WINDOW_MS = _int('BILIM_RL_WINDOW_SEC', 600, 10, 86400) * 1000
RL_PASSWORD_MAX = _int('BILIM_RL_PASSWORD_MAX', 8, 1, 100000)
RL_IP_MAX = _int('BILIM_RL_IP_MAX', 40, 1, 1000000)
RL_ACCESS_MAX = _int('BILIM_RL_ACCESS_MAX', 30, 1, 100000)

# WebSocket
WS_MAX_PAYLOAD = _int('BILIM_WS_MAX_PAYLOAD', 65536, 1024, 1048576)
WS_ROOM_MAX = _int('BILIM_WS_ROOM_MAX', 300, 1, 100000)
WS_TOTAL_MAX = _int('BILIM_WS_TOTAL_MAX', 2000, 1, 1000000)
WS_PING_SEC = _int('BILIM_WS_PING_SEC', 30, 5, 600)
WS_DEAD_SEC = _int('BILIM_WS_DEAD_SEC', 120, 15, 3600)


def production_problems(mail_enabled, owner_emails=()):
    """Önümçilik režiminde başlatmaga päsgel berýän ýetmezçilikler."""
    problems = []
    if not mail_enabled and not ALLOW_DIRECT_AUTH:
        problems.append(
            'SMTP sazlanmady (BILIM_SMTP_USER/PASS ýa-da mail.local.json) — '
            'e-poçta tassyklamasy bolmaz. Wagtlaýyn rugsat: BILIM_ALLOW_DIRECT_AUTH=1')
    if not owner_emails:
        problems.append('Owner e-poçtasy ýok: BILIM_OWNER_EMAIL ýa-da owner.local.json goýuň')
    return problems
