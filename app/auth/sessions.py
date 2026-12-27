"""Sessiýa token-lary: döretmek, barlamak, ýatyrmak, arassalamak.

- Token: `secrets.token_urlsafe(32)` (256 bit) — URL-de, logda görkezilmeýär.
- Möhlet: `sessions.expires` (ms). Möhleti geçen token sessiz hasaplanmaýar
  we şol bir wagtda pozulýar.
- Çykyş (logout): hat pozulýar; rol üýtgände ähli sessiýany ýatyrmak mümkin.
"""
import secrets
import time


def now_ms():
    return int(time.time() * 1000)


def new_session(conn, user_id, ttl_ms, now=None):
    """Täze sessiýa döredýär we tokeni gaýtarýar."""
    now = now_ms() if now is None else now
    token = secrets.token_urlsafe(32)
    conn.execute('INSERT INTO sessions(token, user_id, created, expires) VALUES (?, ?, ?, ?)',
                 (token, int(user_id), now, now + int(ttl_ms)))
    conn.commit()
    return token


def user_for_token(conn, token, now=None):
    """Işjeň sessiýanyň ulanyjysyny (dict) gaýtarýar; ýogsam None."""
    if not token:
        return None
    now = now_ms() if now is None else now
    row = conn.execute(
        'SELECT u.*, s.expires AS s_expires FROM sessions s JOIN users u ON u.id = s.user_id '
        'WHERE s.token = ?', (str(token),)).fetchone()
    if not row:
        return None
    expires = row['s_expires'] if 's_expires' in row.keys() else None
    if expires is not None and int(expires) <= now:
        conn.execute('DELETE FROM sessions WHERE token = ?', (str(token),))
        conn.commit()
        return None
    data = dict(row)
    data.pop('s_expires', None)
    return data


def revoke(conn, token):
    if not token:
        return False
    cur = conn.execute('DELETE FROM sessions WHERE token = ?', (str(token),))
    conn.commit()
    return cur.rowcount > 0


def revoke_all_for_user(conn, user_id, keep=None):
    """Ulanyjynyň ähli sessiýasyny ýatyrmak (rol/parol üýtgände peýdaly)."""
    if keep:
        cur = conn.execute('DELETE FROM sessions WHERE user_id = ? AND token <> ?', (int(user_id), str(keep)))
    else:
        cur = conn.execute('DELETE FROM sessions WHERE user_id = ?', (int(user_id),))
    conn.commit()
    return cur.rowcount


def purge_expired(conn, now=None):
    now = now_ms() if now is None else now
    cur = conn.execute('DELETE FROM sessions WHERE expires IS NOT NULL AND expires <= ?', (now,))
    conn.commit()
    return cur.rowcount
