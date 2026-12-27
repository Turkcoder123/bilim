"""Gatnaşyk çäklendiriji (rate limit) — SQLite esasyly.

Öňki wariant ýatda (in-memory) saklanýardy: serwer täzelende sifrden düşýärdi,
birnäçe prosesde paýlaşylmaýardy we sanawlar çäksiz ösýärdi. Indi her hit
`rate_limits(key, ts)` tablisasyna ýazylýar; köneler yzygiderli pozulýar.
"""
import time


def _now_ms():
    return int(time.time() * 1000)


class RateLimiter:
    """Bir SQLite birikmesi bilen işleýän çäklendiriji."""

    def __init__(self, conn):
        self.conn = conn

    def count(self, key, window_ms, now=None):
        now = _now_ms() if now is None else now
        row = self.conn.execute(
            'SELECT COUNT(*) AS n FROM rate_limits WHERE key = ? AND ts >= ?',
            (str(key), now - int(window_ms))).fetchone()
        return int(row[0]) if row else 0

    def blocked(self, key, limit, window_ms):
        return self.count(key, window_ms) >= int(limit)

    def hit(self, key, window_ms, now=None, cap=200):
        """Bir wagtlyk bellik goşýar.

        `cap` — bir açar üçin saklanýan iň soňky bellikleriň sany: tablisa
        çäksiz ösmez (köne bellikler penjireden çyksa sanalmaz).
        """
        now = _now_ms() if now is None else now
        self.conn.execute('INSERT INTO rate_limits(key, ts) VALUES (?, ?)', (str(key), now))
        self.conn.execute('DELETE FROM rate_limits WHERE key = ? AND rowid NOT IN '
                          '(SELECT rowid FROM rate_limits WHERE key = ? ORDER BY ts DESC LIMIT ?)',
                          (str(key), str(key), int(cap)))
        return True

    def allow(self, key, limit, window_ms, cap=200):
        """Atomik 'sanap-goý': çäk ýetmedik bolsa haky ýazýar we True gaýtarýar."""
        now = _now_ms()
        if self.count(key, window_ms, now) >= int(limit):
            return False
        self.hit(key, window_ms, now, cap)
        return True

    def reset(self, key):
        self.conn.execute('DELETE FROM rate_limits WHERE key = ?', (str(key),))

    @staticmethod
    def cleanup(conn, max_age_ms):
        """Möhleti geçen ýazgylary pozýar (tablisa çäksiz ösmez)."""
        try:
            conn.execute('DELETE FROM rate_limits WHERE ts < ?', (_now_ms() - int(max_age_ms),))
            conn.commit()
        except Exception:
            pass
