"""Gatnaşyk çäklendiriji (rate limit) — SQLite esasyly, atomik.

- `allow()` «sanap-goý» ädimini bitewi edýär: `BEGIN IMMEDIATE` aşagynda
  sanyp, çäk ýetmedik bolsa şol bir tranzaksiýada ýazýar. Şeýlelikde bir
  wagtda gelen soraglar çäkden geçip bilmeýär.
- Çagyryjy eýýäm öz ýazgy tranzaksiýasynyň içinde bolsa (`conn.in_transaction`)
  täze tranzaksiýa açmaýar — ol halda yazgy eýýäm RESERVED gulpy astynda
  bolýar; diňe `COMMIT`-y çagyryjy edýär (iç-içe tranzaksiýa säwligi bolmaýar).
- Her hit `rate_limits(key, ts)` haty; bir açar üçin iň köp `cap` bellik
  saklanýar, köneler arassalaýyşda pozulýar.
"""
import time


def _now_ms():
    return int(time.time() * 1000)


class RateLimiter:
    """Bir SQLite birikmesi bilen işleýän çäklendiriji."""

    def __init__(self, conn):
        self.conn = conn

    # ---------- içerki kömekçi ----------
    def _tx(self, fn):
        """fn()-i bitewi tranzaksiýada ýerine ýetirýär (zerur bolsa özi açýar)."""
        own = not self.conn.in_transaction
        if own:
            self.conn.execute('BEGIN IMMEDIATE')
        try:
            result = fn()
        except Exception:
            if own:
                try:
                    self.conn.rollback()
                except Exception:
                    pass
            raise
        if own:
            self.conn.commit()
        return result

    def _count(self, key, window_ms, now):
        row = self.conn.execute(
            'SELECT COUNT(*) AS n FROM rate_limits WHERE key = ? AND ts >= ?',
            (str(key), now - int(window_ms))).fetchone()
        return int(row[0]) if row else 0

    def _insert(self, key, now, cap):
        self.conn.execute('INSERT INTO rate_limits(key, ts) VALUES (?, ?)', (str(key), now))
        self.conn.execute('DELETE FROM rate_limits WHERE key = ? AND rowid NOT IN '
                          '(SELECT rowid FROM rate_limits WHERE key = ? ORDER BY ts DESC LIMIT ?)',
                          (str(key), str(key), int(cap)))

    # ---------- açyk API ----------
    def count(self, key, window_ms, now=None):
        return self._count(key, window_ms, _now_ms() if now is None else now)

    def blocked(self, key, limit, window_ms):
        return self._count(key, window_ms, _now_ms()) >= int(limit)

    def hit(self, key, window_ms, now=None, cap=200):
        """Bir wagtlyk bellik goşýar (çäk barlanmaýar)."""
        now = _now_ms() if now is None else now

        def run():
            self._insert(key, now, cap)
            return True
        return self._tx(run)

    def allow(self, key, limit, window_ms, cap=200):
        """Atomik «sanap-goý»: çäk ýetmedik bolsa haky ýazýar we True gaýtarýar."""
        now = _now_ms()

        def run():
            if self._count(key, window_ms, now) >= int(limit):
                return False
            self._insert(key, now, cap)
            return True
        return self._tx(run)

    def release(self, key):
        """Iň soňky belligi yzyna alýar (üstünlikli giriş synanyşygy hasaba alynmaz)."""

        def run():
            cur = self.conn.execute(
                'DELETE FROM rate_limits WHERE rowid = (SELECT rowid FROM rate_limits '
                'WHERE key = ? ORDER BY ts DESC, rowid DESC LIMIT 1)', (str(key),))
            return cur.rowcount > 0
        return self._tx(run)

    def reset(self, key):
        def run():
            self.conn.execute('DELETE FROM rate_limits WHERE key = ?', (str(key),))
            return True
        return self._tx(run)

    @staticmethod
    def cleanup(conn, max_age_ms):
        """Möhleti geçen ýazgylary pozýar (tablisa çäksiz ösmez)."""
        try:
            conn.execute('DELETE FROM rate_limits WHERE ts < ?', (_now_ms() - int(max_age_ms),))
            conn.commit()
        except Exception:
            pass
