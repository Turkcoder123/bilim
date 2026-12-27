"""WebSocket üçin bir gezeklik, gysga ömürli bilet (ticket).

Müşderi ilki bilen adaty HTTP bilen (`POST /api/ws/ticket`, Bearer token) bilet
alýar, soň `/ws?ticket=...` bilen baglanýar. Uzak ömürli sessiýa tokeni
WebSocket URL-inde görkezilmeýär (loglara, proksi ýazgylaryna düşmez).
"""
import secrets


def now_ms():
    import time
    return int(time.time() * 1000)


def issue(conn, user_id, ttl_ms):
    """Täze bilet döredýär (bir gezek ulanylýar, `ttl_ms` soň güýjüni ýitirýär)."""
    now = now_ms()
    ticket = secrets.token_urlsafe(24)
    conn.execute('INSERT INTO ws_tickets(ticket, user_id, created, expires, used) VALUES (?, ?, ?, ?, 0)',
                 (ticket, int(user_id), now, now + int(ttl_ms)))
    conn.commit()
    return ticket, now + int(ttl_ms)


def consume(conn, ticket):
    """Bileti sarp edýär → user_id (ýa-da None). Atomik: diňe bir gezek."""
    ticket = str(ticket or '')
    if not ticket:
        return None
    now = now_ms()
    cur = conn.execute(
        'UPDATE ws_tickets SET used = 1 WHERE ticket = ? AND used = 0 AND expires >= ?',
        (ticket, now))
    conn.commit()
    if cur.rowcount <= 0:
        return None
    row = conn.execute('SELECT user_id FROM ws_tickets WHERE ticket = ?', (ticket,)).fetchone()
    if not row:
        return None
    conn.execute('DELETE FROM ws_tickets WHERE ticket = ?', (ticket,))
    conn.commit()
    return int(row['user_id'] if 'user_id' in row.keys() else row[0])


def revoke_for_user(conn, user_id):
    """Çykyş edilende ulanylmadyk biletler hem pozulýar."""
    cur = conn.execute('DELETE FROM ws_tickets WHERE user_id = ?', (int(user_id),))
    conn.commit()
    return cur.rowcount


def purge(conn):
    cur = conn.execute('DELETE FROM ws_tickets WHERE expires < ? OR used = 1', (now_ms(),))
    conn.commit()
    return cur.rowcount
